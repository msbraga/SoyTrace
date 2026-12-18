ALTER TABLE public.verificacoes_desmatamento
  ADD COLUMN lote_id uuid REFERENCES public.lotes(id) ON DELETE RESTRICT,
  ADD COLUMN executado_por uuid,
  ADD COLUMN modo text NOT NULL DEFAULT 'demonstracao' CHECK (modo IN ('real','demonstracao')),
  ADD COLUMN area_declarada_ha numeric,
  ADD COLUMN area_cultivada_ha numeric,
  ADD COLUMN pct_divergente numeric(7,3) CHECK (pct_divergente IS NULL OR pct_divergente BETWEEN 0 AND 100),
  ADD COLUMN perda_dentro_ha numeric,
  ADD COLUMN perda_entorno_ha numeric,
  ADD COLUMN poligono_declarado jsonb,
  ADD COLUMN poligono_detectado jsonb,
  ADD COLUMN poligono_perda jsonb,
  ADD COLUMN periodo_antes text,
  ADD COLUMN periodo_depois text,
  ADD COLUMN cenas jsonb,
  ADD COLUMN prodes jsonb,
  ADD COLUMN explicacao_pt text,
  ADD COLUMN explicacao_en text,
  ADD COLUMN motivos jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN metodo_versao text;
COMMENT ON COLUMN public.verificacoes_desmatamento.relatorio_path IS 'DEPRECATED: o relatorio em PDF e gerado a partir dos dados da verificacao';
CREATE INDEX verificacoes_lote_idx ON public.verificacoes_desmatamento (lote_id, verificado_em DESC);

CREATE FUNCTION public.user_lote_resultado_ids() RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT l.id FROM public.lotes l
   WHERE l.produtor_id = auth.uid() AND public.is_approved(auth.uid())
  UNION
  SELECT v.lote_id FROM public.lote_vinculos v
   WHERE v.user_id = auth.uid() AND v.papel = 'importador' AND v.status = 'ativo' AND v.aceite = 'aceito'
     AND public.is_approved(auth.uid())
$$;
REVOKE ALL ON FUNCTION public.user_lote_resultado_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.user_lote_resultado_ids() TO authenticated, service_role;

DROP POLICY "verificacoes_select" ON public.verificacoes_desmatamento;
CREATE POLICY "verificacoes_select" ON public.verificacoes_desmatamento FOR SELECT TO authenticated
  USING (lote_id IN (SELECT public.user_lote_resultado_ids()) OR (SELECT public.is_admin()));

CREATE FUNCTION public.selo_conformidade(_lotes uuid[]) RETURNS TABLE(lote_id uuid, resultado public.verificacao_resultado, modo text, verificado_em timestamptz, atual boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT DISTINCT ON (v.lote_id) v.lote_id, v.resultado, v.modo, v.verificado_em,
    EXISTS(SELECT 1 FROM public.documentos d WHERE d.id = v.documento_id AND d.oficial AND d.excluido_em IS NULL)
  FROM public.verificacoes_desmatamento v
  WHERE v.lote_id = ANY(_lotes) AND (v.lote_id IN (SELECT public.user_lote_ids()) OR public.is_admin())
  ORDER BY v.lote_id, v.verificado_em DESC, v.id
$$;
REVOKE ALL ON FUNCTION public.selo_conformidade(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.selo_conformidade(uuid[]) TO authenticated, service_role;

CREATE FUNCTION public.registrar_verificacao(_ator uuid, _lote_id uuid, _documento_id uuid, _dados jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _talhao uuid; _d public.documentos; _id uuid; _res public.verificacao_resultado; _modo text;
BEGIN
 IF _ator IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_ator AND status='aprovado')
    OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_ator AND role='produtor') THEN
   RAISE EXCEPTION 'NAO_AUTORIZADO' USING errcode='42501'; END IF;
 SELECT talhao_id INTO _talhao FROM public.lotes WHERE id=_lote_id AND produtor_id=_ator;
 IF _talhao IS NULL THEN RAISE EXCEPTION 'NAO_AUTORIZADO' USING errcode='42501'; END IF;
 SELECT * INTO _d FROM public.documentos WHERE id=_documento_id AND lote_id=_lote_id AND tipo='area_declarada' AND oficial AND excluido_em IS NULL AND poligono IS NOT NULL AND area_ha > 0;
 IF _d.id IS NULL THEN RAISE EXCEPTION 'SEM_AREA_OFICIAL'; END IF;
 _modo := _dados->>'modo';
 IF _modo IS NULL OR _modo NOT IN ('real','demonstracao') OR coalesce(_dados->>'resultado','') NOT IN ('conforme','atencao','nao_conforme') THEN RAISE EXCEPTION 'DADOS_INVALIDOS'; END IF;
 _res := (_dados->>'resultado')::public.verificacao_resultado;
 PERFORM set_config('soytrace.actor', _ator::text, true);
 INSERT INTO public.verificacoes_desmatamento(talhao_id, documento_id, lote_id, executado_por, resultado, modo,
   pct_desmatamento, pct_sobreposicao, relatorio, area_declarada_ha, area_cultivada_ha, pct_divergente,
   perda_dentro_ha, perda_entorno_ha, poligono_declarado, poligono_detectado, poligono_perda,
   periodo_antes, periodo_depois, cenas, prodes, explicacao_pt, explicacao_en, motivos, metodo_versao)
 VALUES (_talhao, _d.id, _lote_id, _ator, _res, _modo,
   least(100, greatest(0, (_dados->>'pct_perda')::numeric)), least(100, greatest(0, (_dados->>'pct_sobreposicao')::numeric)),
   _dados->'relatorio', _d.area_ha, greatest(0, (_dados->>'area_cultivada_ha')::numeric),
   least(100, greatest(0, (_dados->>'pct_divergente')::numeric)),
   greatest(0, (_dados->>'perda_dentro_ha')::numeric), greatest(0, (_dados->>'perda_entorno_ha')::numeric),
   _d.poligono, _dados->'poligono_detectado', _dados->'poligono_perda',
   _dados->>'periodo_antes', _dados->>'periodo_depois', _dados->'cenas', _dados->'prodes',
   left(_dados->>'explicacao_pt', 4000), left(_dados->>'explicacao_en', 4000),
   coalesce(_dados->'motivos', '[]'::jsonb), _dados->>'metodo_versao')
 RETURNING id INTO _id;
 RETURN _id;
END; $$;
REVOKE ALL ON FUNCTION public.registrar_verificacao(uuid,uuid,uuid,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_verificacao(uuid,uuid,uuid,jsonb) TO service_role;

CREATE FUNCTION public.registrar_acesso_verificacao(_verificacao_id uuid, _acao text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _lote uuid; _r public.app_role; _empresa text;
BEGIN
 IF _acao NOT IN ('visualizacao','download') THEN RAISE EXCEPTION 'ACAO_INVALIDA'; END IF;
 SELECT v.lote_id INTO _lote FROM public.verificacoes_desmatamento v
  WHERE v.id=_verificacao_id AND (v.lote_id IN (SELECT public.user_lote_resultado_ids()) OR public.is_admin());
 IF _lote IS NULL THEN RAISE EXCEPTION 'NAO_AUTORIZADO' USING errcode='42501'; END IF;
 SELECT r.role, p.empresa INTO _r, _empresa FROM public.user_roles r JOIN public.profiles p ON p.id=r.user_id WHERE r.user_id=auth.uid();
 INSERT INTO public.audit_log(user_id,acao,tabela,registro_id,lote_id,dados,papel,empresa,documento_nome)
 VALUES(auth.uid(),_acao,'verificacoes_desmatamento',_verificacao_id,_lote,'{}'::jsonb,_r,_empresa,'Relatório de conformidade ambiental');
END; $$;
REVOKE ALL ON FUNCTION public.registrar_acesso_verificacao(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_acesso_verificacao(uuid,text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.audit_trigger() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _row jsonb; _lote uuid; _uid uuid; _papel public.app_role; _empresa text; _acao text; _doc text;
BEGIN
 IF tg_op='DELETE' THEN _row:=to_jsonb(OLD); ELSE _row:=to_jsonb(NEW); END IF;
 _row:=_row-'qr_token'-'poligono'-'poligono_declarado'-'poligono_detectado'-'poligono_perda'-'explicacao_pt'-'explicacao_en'-'relatorio'-'cenas';
 _uid:=coalesce(auth.uid(),nullif(current_setting('soytrace.actor',true),'')::uuid);
 SELECT r.role,p.empresa INTO _papel,_empresa FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.id WHERE p.id=_uid LIMIT 1;
 IF tg_table_name='lotes' THEN _lote:=(_row->>'id')::uuid; ELSE _lote:=nullif(_row->>'lote_id','')::uuid; END IF;
 _acao:=tg_op;
 IF tg_table_name='documentos' THEN
 _doc:=coalesce(nullif(_row->>'titulo',''),nullif(_row->>'nome_arquivo',''),_row->>'tipo');
 IF tg_op='INSERT' THEN _acao:=CASE WHEN NEW.versao>1 THEN 'nova_versao' ELSE 'upload' END;
 ELSIF tg_op='UPDATE' THEN IF OLD.excluido_em IS NULL AND NEW.excluido_em IS NOT NULL THEN _acao:='exclusao'; ELSIF OLD.oficial IS DISTINCT FROM NEW.oficial THEN _acao:='area_oficial'; END IF; END IF;
 ELSIF tg_table_name='lote_vinculos' THEN
 IF tg_op='INSERT' THEN _acao:='vinculo_criado'; ELSIF tg_op='DELETE' THEN _acao:='vinculo_removido'; ELSIF OLD.status IS DISTINCT FROM NEW.status THEN _acao:='vinculo_encerrado'; ELSIF OLD.aceite IS DISTINCT FROM NEW.aceite THEN _acao:='vinculo_aceite'; ELSE _acao:='vinculo_atualizado'; END IF;
 ELSIF tg_table_name='verificacoes_desmatamento' THEN
 IF tg_op='INSERT' THEN _acao:='verificacao_executada'; END IF;
 SELECT 'Área declarada: '||coalesce(nullif(d.titulo,''),d.nome_arquivo)||' (v'||d.versao||')' INTO _doc FROM public.documentos d WHERE d.id=nullif(_row->>'documento_id','')::uuid;
 END IF;
 INSERT INTO public.audit_log(user_id,acao,tabela,registro_id,lote_id,dados,papel,empresa,documento_nome) VALUES(_uid,_acao,tg_table_name,nullif(_row->>'id','')::uuid,_lote,_row,_papel,_empresa,_doc); RETURN NULL;
END; $$;