CREATE UNIQUE INDEX documentos_arquivo_path_unique ON public.documentos(arquivo_path);
CREATE OR REPLACE FUNCTION public.registrar_documento(_ator uuid,_lote_id uuid,_path text,_tipo text,_titulo text DEFAULT '',_validade date DEFAULT NULL,_poligono jsonb DEFAULT NULL,_area_ha numeric DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _meta jsonb; _nome text; _ext text; _size bigint; _mime text; _versao int; _id uuid;
BEGIN
 IF _ator IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_ator AND status='aprovado') OR NOT EXISTS(SELECT 1 FROM public.lotes WHERE id=_lote_id AND produtor_id=_ator) THEN RAISE EXCEPTION 'NAO_AUTORIZADO' USING errcode='42501'; END IF;
 IF _tipo NOT IN ('area_declarada','recibo_car','licenca_ambiental','nota_fiscal','certificado_fitossanitario','laudo_qualidade','certificado_origem','outros') OR (_tipo='outros' AND char_length(btrim(_titulo)) NOT BETWEEN 1 AND 120) THEN RAISE EXCEPTION 'TIPO_DOCUMENTO_INVALIDO'; END IF;
 IF split_part(_path,'/',1)<>_lote_id::text THEN RAISE EXCEPTION 'ARQUIVO_INVALIDO'; END IF;
 PERFORM 1 FROM public.lotes WHERE id=_lote_id FOR UPDATE;
 SELECT id INTO _id FROM public.documentos WHERE arquivo_path=_path AND lote_id=_lote_id AND enviado_por=_ator;
 IF _id IS NOT NULL THEN RETURN _id; END IF;
 SELECT metadata INTO _meta FROM storage.objects WHERE bucket_id='documentos' AND name=_path AND owner_id=_ator::text;
 IF _meta IS NULL THEN RAISE EXCEPTION 'ARQUIVO_INVALIDO'; END IF;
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
