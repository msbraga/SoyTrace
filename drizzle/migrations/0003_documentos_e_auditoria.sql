ALTER TABLE public.documentos ADD COLUMN titulo text NOT NULL DEFAULT '', ADD COLUMN nome_arquivo text NOT NULL DEFAULT '', ADD COLUMN mime text NOT NULL DEFAULT '', ADD COLUMN tamanho_bytes bigint NOT NULL DEFAULT 0, ADD COLUMN oficial boolean NOT NULL DEFAULT false, ADD COLUMN poligono jsonb, ADD COLUMN area_ha numeric;
ALTER TABLE public.talhoes ADD COLUMN documento_origem_id uuid REFERENCES public.documentos(id);
CREATE INDEX talhoes_documento_origem_idx ON public.talhoes(documento_origem_id);
COMMENT ON COLUMN public.talhoes.documento_origem_path IS 'DEPRECATED: documentos novos usam documento_origem_id; mantido para origem anterior.';
CREATE INDEX documentos_lote_tipo_versao_idx ON public.documentos(lote_id,tipo,versao DESC);
CREATE INDEX documentos_validade_idx ON public.documentos(validade) WHERE excluido_em IS NULL;
ALTER TABLE public.audit_log ADD COLUMN papel public.app_role, ADD COLUMN empresa text, ADD COLUMN documento_nome text;
REVOKE INSERT, UPDATE ON public.documentos FROM authenticated;
REVOKE UPDATE (excluido_em,excluido_por) ON public.documentos FROM authenticated;
REVOKE UPDATE (qr_status) ON public.lotes FROM authenticated;
ALTER POLICY documentos_insert ON public.documentos WITH CHECK (enviado_por=(SELECT auth.uid()) AND lote_id IN (SELECT id FROM public.lotes WHERE produtor_id=(SELECT auth.uid())) AND (SELECT public.is_approved((SELECT auth.uid()))));
ALTER POLICY documentos_soft_delete ON public.documentos USING (lote_id IN (SELECT id FROM public.lotes WHERE produtor_id=(SELECT auth.uid())) AND (SELECT public.is_approved((SELECT auth.uid())))) WITH CHECK (excluido_por=(SELECT auth.uid()) AND excluido_em IS NOT NULL);
ALTER POLICY documentos_bucket_select ON storage.objects USING (false);
ALTER POLICY documentos_bucket_insert ON storage.objects WITH CHECK (bucket_id='documentos' AND (storage.foldername(name))[1] IN (SELECT id::text FROM public.lotes WHERE produtor_id=(SELECT auth.uid())) AND (SELECT public.is_approved((SELECT auth.uid()))));
CREATE OR REPLACE FUNCTION public.documentacao_faltante(_lote uuid) RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT ARRAY(SELECT requisito FROM unnest(ARRAY['area_declarada','nota_fiscal','certificado_fitossanitario']) requisito WHERE NOT EXISTS (
 SELECT 1 FROM public.documentos d WHERE d.lote_id=_lote AND d.tipo=requisito AND d.excluido_em IS NULL AND (d.validade IS NULL OR d.validade >= (now() AT TIME ZONE 'America/Sao_Paulo')::date) AND
 CASE WHEN requisito='area_declarada' THEN d.oficial AND d.poligono IS NOT NULL AND d.area_ha>0 ELSE d.versao=(SELECT max(v.versao) FROM public.documentos v WHERE v.lote_id=d.lote_id AND v.tipo=d.tipo) END));
$$;
REVOKE ALL ON FUNCTION public.documentacao_faltante(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.documentacao_faltante(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.resumo_documentacao(_lotes uuid[]) RETURNS TABLE(lote_id uuid,faltantes text[],qr_calculado public.qr_status) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT l.id, public.documentacao_faltante(l.id), CASE WHEN l.qr_status='encerrado' THEN 'encerrado'::public.qr_status WHEN cardinality(public.documentacao_faltante(l.id))=0 THEN 'ativo'::public.qr_status ELSE 'rascunho'::public.qr_status END
 FROM public.lotes l WHERE l.id=ANY(_lotes) AND (l.id IN (SELECT public.user_lote_ids()) OR public.is_admin());
$$;
REVOKE ALL ON FUNCTION public.resumo_documentacao(uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.resumo_documentacao(uuid[]) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.atualizar_qr_documentos() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _lote uuid; _qr public.qr_status; BEGIN _lote:=coalesce(NEW.lote_id,OLD.lote_id); _qr:=CASE WHEN cardinality(public.documentacao_faltante(_lote))=0 THEN 'ativo'::public.qr_status ELSE 'rascunho'::public.qr_status END; UPDATE public.lotes SET qr_status=_qr WHERE id=_lote AND qr_status<>'encerrado' AND qr_status IS DISTINCT FROM _qr; RETURN NULL; END;
$$;
REVOKE ALL ON FUNCTION public.atualizar_qr_documentos() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER documentos_qr AFTER INSERT OR UPDATE OR DELETE ON public.documentos FOR EACH ROW EXECUTE FUNCTION public.atualizar_qr_documentos();
CREATE OR REPLACE FUNCTION public.audit_trigger() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _row jsonb; _lote uuid; _uid uuid; _papel public.app_role; _empresa text; _acao text; _doc text;
BEGIN
 IF tg_op='DELETE' THEN _row:=to_jsonb(OLD); ELSE _row:=to_jsonb(NEW); END IF;
 _row:=_row-'qr_token'-'poligono'; _uid:=coalesce(auth.uid(),nullif(current_setting('soytrace.actor',true),'')::uuid);
 SELECT r.role,p.empresa INTO _papel,_empresa FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.id WHERE p.id=_uid LIMIT 1;
 IF tg_table_name='lotes' THEN _lote:=(_row->>'id')::uuid; ELSE _lote:=nullif(_row->>'lote_id','')::uuid; END IF;
 _acao:=tg_op;
 IF tg_table_name='documentos' THEN
 _doc:=coalesce(nullif(_row->>'titulo',''),nullif(_row->>'nome_arquivo',''),_row->>'tipo');
 IF tg_op='INSERT' THEN _acao:=CASE WHEN NEW.versao>1 THEN 'nova_versao' ELSE 'upload' END;
 ELSIF tg_op='UPDATE' THEN IF OLD.excluido_em IS NULL AND NEW.excluido_em IS NOT NULL THEN _acao:='exclusao'; ELSIF OLD.oficial IS DISTINCT FROM NEW.oficial THEN _acao:='area_oficial'; END IF; END IF;
 ELSIF tg_table_name='lote_vinculos' THEN
 IF tg_op='INSERT' THEN _acao:='vinculo_criado'; ELSIF tg_op='DELETE' THEN _acao:='vinculo_removido'; ELSIF OLD.status IS DISTINCT FROM NEW.status THEN _acao:='vinculo_encerrado'; ELSIF OLD.aceite IS DISTINCT FROM NEW.aceite THEN _acao:='vinculo_aceite'; ELSE _acao:='vinculo_atualizado'; END IF;
 END IF;
 INSERT INTO public.audit_log(user_id,acao,tabela,registro_id,lote_id,dados,papel,empresa,documento_nome) VALUES(_uid,_acao,tg_table_name,nullif(_row->>'id','')::uuid,_lote,_row,_papel,_empresa,_doc); RETURN NULL;
END; $$;
CREATE OR REPLACE FUNCTION public.registrar_documento(_ator uuid,_lote_id uuid,_path text,_tipo text,_titulo text DEFAULT '',_validade date DEFAULT NULL,_poligono jsonb DEFAULT NULL,_area_ha numeric DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _meta jsonb; _nome text; _ext text; _size bigint; _mime text; _versao int; _id uuid;
BEGIN
 IF _ator IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_ator AND status='aprovado') OR NOT EXISTS(SELECT 1 FROM public.lotes WHERE id=_lote_id AND produtor_id=_ator) THEN RAISE EXCEPTION 'NAO_AUTORIZADO' USING errcode='42501'; END IF;
 IF _tipo NOT IN ('area_declarada','recibo_car','licenca_ambiental','nota_fiscal','certificado_fitossanitario','laudo_qualidade','certificado_origem','outros') OR (_tipo='outros' AND char_length(btrim(_titulo)) NOT BETWEEN 1 AND 120) THEN RAISE EXCEPTION 'TIPO_DOCUMENTO_INVALIDO'; END IF;
 IF split_part(_path,'/',1)<>_lote_id::text THEN RAISE EXCEPTION 'ARQUIVO_INVALIDO'; END IF;
 SELECT metadata INTO _meta FROM storage.objects WHERE bucket_id='documentos' AND name=_path AND owner_id=_ator::text;
 IF _meta IS NULL OR EXISTS(SELECT 1 FROM public.documentos WHERE arquivo_path=_path) THEN RAISE EXCEPTION 'ARQUIVO_INVALIDO'; END IF;
 _nome:=regexp_replace(_path,'^.*/',''); _ext:=lower(substring(_nome from '\.([^.]+)$')); _size:=(_meta->>'size')::bigint; _mime:=_meta->>'mimetype';
 IF _size IS NULL OR _size<=0 OR _size>20971520 THEN RAISE EXCEPTION 'TAMANHO_ARQUIVO_INVALIDO'; END IF;
 IF _tipo='area_declarada' THEN IF _ext NOT IN ('geojson','json','kml','zip') OR _poligono IS NULL OR _area_ha IS NULL OR _area_ha<=0 THEN RAISE EXCEPTION 'GEOMETRIA_INVALIDA'; END IF;
 ELSIF _ext NOT IN ('pdf','jpg','jpeg','png') THEN RAISE EXCEPTION 'FORMATO_INVALIDO'; END IF;
 PERFORM 1 FROM public.lotes WHERE id=_lote_id FOR UPDATE;
 PERFORM set_config('soytrace.actor',_ator::text,true);
 SELECT coalesce(max(versao),0)+1 INTO _versao FROM public.documentos WHERE lote_id=_lote_id AND tipo=_tipo AND (_tipo<>'outros' OR lower(btrim(titulo))=lower(btrim(_titulo)));
 IF _tipo='area_declarada' THEN UPDATE public.documentos SET oficial=false WHERE lote_id=_lote_id AND oficial; END IF;
 INSERT INTO public.documentos(lote_id,tipo,titulo,versao,arquivo_path,validade,enviado_por,nome_arquivo,mime,tamanho_bytes,oficial,poligono,area_ha) VALUES(_lote_id,_tipo,btrim(_titulo),_versao,_path,_validade,_ator,_nome,_mime,_size,_tipo='area_declarada',_poligono,_area_ha) RETURNING id INTO _id;
 IF _tipo='area_declarada' THEN UPDATE public.talhoes SET poligono=_poligono,area_ha=_area_ha,documento_origem_id=_id WHERE id=(SELECT talhao_id FROM public.lotes WHERE id=_lote_id); END IF;
 RETURN _id;
END; $$;
REVOKE ALL ON FUNCTION public.registrar_documento(uuid,uuid,text,text,text,date,jsonb,numeric) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_documento(uuid,uuid,text,text,text,date,jsonb,numeric) TO service_role;
CREATE OR REPLACE FUNCTION public.excluir_documento(_documento_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _lote uuid; BEGIN
 SELECT d.lote_id INTO _lote FROM public.documentos d JOIN public.lotes l ON l.id=d.lote_id WHERE d.id=_documento_id AND d.excluido_em IS NULL AND l.produtor_id=auth.uid() AND public.is_approved(auth.uid());
 IF _lote IS NULL THEN RAISE EXCEPTION 'NAO_AUTORIZADO' USING errcode='42501'; END IF;
 PERFORM 1 FROM public.lotes WHERE id=_lote FOR UPDATE;
 UPDATE public.documentos SET excluido_em=now(),excluido_por=auth.uid(),oficial=false WHERE id=_documento_id;
 UPDATE public.talhoes SET documento_origem_id=NULL,poligono=NULL,area_ha=NULL WHERE documento_origem_id=_documento_id;
 END; $$;
CREATE OR REPLACE FUNCTION public.definir_area_oficial(_documento_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _d public.documentos; BEGIN
 SELECT d.* INTO _d FROM public.documentos d JOIN public.lotes l ON l.id=d.lote_id WHERE d.id=_documento_id AND d.tipo='area_declarada' AND d.excluido_em IS NULL AND l.produtor_id=auth.uid() AND public.is_approved(auth.uid());
 IF _d.id IS NULL THEN RAISE EXCEPTION 'NAO_AUTORIZADO' USING errcode='42501'; END IF;
 PERFORM 1 FROM public.lotes WHERE id=_d.lote_id FOR UPDATE;
 UPDATE public.documentos SET oficial=false WHERE lote_id=_d.lote_id AND oficial;
 UPDATE public.documentos SET oficial=true WHERE id=_d.id;
 UPDATE public.talhoes SET poligono=_d.poligono,area_ha=_d.area_ha,documento_origem_id=_d.id WHERE id=(SELECT talhao_id FROM public.lotes WHERE id=_d.lote_id);
 END; $$;
REVOKE ALL ON FUNCTION public.excluir_documento(uuid),public.definir_area_oficial(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.excluir_documento(uuid),public.definir_area_oficial(uuid) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.acessar_documento(_documento_id uuid,_acao text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _d public.documentos; _r public.app_role; _empresa text; BEGIN
 IF _acao NOT IN ('visualizacao','download') THEN RAISE EXCEPTION 'ACAO_INVALIDA'; END IF;
 SELECT * INTO _d FROM public.documentos WHERE id=_documento_id AND excluido_em IS NULL AND (lote_id IN (SELECT public.user_lote_ids()) OR public.is_admin());
 IF _d.id IS NULL THEN RAISE EXCEPTION 'NAO_AUTORIZADO' USING errcode='42501'; END IF;
 SELECT r.role,p.empresa INTO _r,_empresa FROM public.user_roles r JOIN public.profiles p ON p.id=r.user_id WHERE r.user_id=auth.uid();
 IF _acao='download' AND _r NOT IN ('produtor','armazem','importador','admin') THEN RAISE EXCEPTION 'DOWNLOAD_NAO_AUTORIZADO' USING errcode='42501'; END IF;
 INSERT INTO public.audit_log(user_id,acao,tabela,registro_id,lote_id,dados,papel,empresa,documento_nome) VALUES(auth.uid(),_acao,'documentos',_d.id,_d.lote_id,jsonb_build_object('tipo',_d.tipo,'versao',_d.versao),_r,_empresa,coalesce(nullif(_d.titulo,''),_d.nome_arquivo));
 RETURN _d.arquivo_path; END; $$;
REVOKE ALL ON FUNCTION public.acessar_documento(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.acessar_documento(uuid,text) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.lote_auditoria(_lote_id uuid,_pagina integer DEFAULT 1) RETURNS TABLE(id bigint,criado_em timestamptz,ultima_em timestamptz,acao text,documento text,papel public.app_role,empresa text,quantidade bigint) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 WITH base AS (SELECT a.*, CASE WHEN a.acao='visualizacao' THEN lag(a.criado_em) OVER(PARTITION BY a.user_id,a.registro_id,a.acao ORDER BY a.criado_em,a.id) ELSE NULL END anterior FROM public.audit_log a WHERE a.lote_id=_lote_id AND (_lote_id IN (SELECT public.user_lote_ids()) OR public.is_admin())),
 grupos AS (SELECT *,sum(CASE WHEN acao<>'visualizacao' OR anterior IS NULL OR criado_em-anterior>interval '30 minutes' THEN 1 ELSE 0 END) OVER(PARTITION BY user_id,registro_id,acao ORDER BY criado_em,id) grupo FROM base),
 proj AS (SELECT min(id) id,min(criado_em) criado_em,max(criado_em) ultima_em,acao,max(coalesce(documento_nome,CASE WHEN tabela='documentos' THEN dados->>'tipo' ELSE tabela END)) documento,papel,empresa,count(*) quantidade FROM grupos GROUP BY user_id,registro_id,acao,papel,empresa,grupo)
 SELECT * FROM proj ORDER BY ultima_em DESC,id DESC LIMIT 31 OFFSET (greatest(1,least(_pagina,100000))-1)*30;
 $$;
REVOKE ALL ON FUNCTION public.lote_auditoria(uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.lote_auditoria(uuid,integer) TO authenticated,service_role;
