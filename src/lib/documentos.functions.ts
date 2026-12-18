import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { MAX_ARQUIVO, TIPOS_DOCUMENTO, validarArquivo, extensao, MIME_EXT } from "./documentos";

export const finalizarDocumento = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      loteId: z.string().uuid(),
      path: z.string().max(500),
      tipo: z.enum(
        Object.keys(TIPOS_DOCUMENTO) as [
          keyof typeof TIPOS_DOCUMENTO,
          ...(keyof typeof TIPOS_DOCUMENTO)[],
        ],
      ),
      titulo: z.string().max(120),
      validade: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .nullable(),
    }),
  )
  .handler(async ({ data, context }) => {
    const lote = await context.supabase
      .from("lotes")
      .select("id,produtor_id")
      .eq("id", data.loteId)
      .maybeSingle();
    if (
      lote.error ||
      lote.data?.produtor_id !== context.userId ||
      !data.path.startsWith(data.loteId + "/")
    )
      throw new Error("NAO_AUTORIZADO");
    const existente = await context.supabase
      .from("documentos")
      .select("id")
      .eq("arquivo_path", data.path)
      .limit(1);
    if (existente.error) throw new Error("ARQUIVO_INVALIDO");
    if (existente.data[0]) return { id: existente.data[0].id };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const bucket = supabaseAdmin.storage.from("documentos");
    const info = await bucket.info(data.path);
    if (info.error || !info.data || !info.data.size || info.data.size > MAX_ARQUIVO)
      throw new Error("ARQUIVO_INVALIDO");
    const nome = data.path.split("/").pop() ?? "";
    validarArquivo(nome, info.data.size, data.tipo);
    if (info.data.contentType !== MIME_EXT[extensao(nome)]) throw new Error("FORMATO_INVALIDO");
    const arquivo = await bucket.download(data.path);
    if (arquivo.error || !arquivo.data) throw new Error("ARQUIVO_INVALIDO");
    const bytes = await arquivo.data.arrayBuffer();
    const { lerGeoespacial, validarAssinatura } = await import("./geoespacial");
    let geometria: Awaited<ReturnType<typeof lerGeoespacial>> | null = null;
    if (data.tipo === "area_declarada") geometria = await lerGeoespacial(bytes, nome);
    else validarAssinatura(bytes, nome);
    const r = await supabaseAdmin.rpc("registrar_documento", {
      _ator: context.userId,
      _lote_id: data.loteId,
      _path: data.path,
      _tipo: data.tipo,
      _titulo: data.titulo,
      ...(data.validade ? { _validade: data.validade } : {}),
      ...(geometria
        ? { _poligono: JSON.parse(JSON.stringify(geometria.poligono)), _area_ha: geometria.areaHa }
        : {}),
    });
    if (r.error) throw new Error(r.error.message);
    return { id: r.data };
  });
export const obterDocumento = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), acao: z.enum(["visualizacao", "download"]) }))
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("acessar_documento", {
      _documento_id: data.id,
      _acao: data.acao,
    });
    if (r.error || !r.data) throw new Error(r.error?.message ?? "NAO_AUTORIZADO");
    const doc = await context.supabase
      .from("documentos")
      .select("nome_arquivo,mime")
      .eq("id", data.id)
      .single();
    if (doc.error) throw new Error("NAO_AUTORIZADO");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const url = await supabaseAdmin.storage
      .from("documentos")
      .createSignedUrl(
        r.data,
        60,
        data.acao === "download" ? { download: doc.data.nome_arquivo } : undefined,
      );
    if (url.error) throw new Error("ARQUIVO_INDISPONIVEL");
    return { url: url.data.signedUrl, nome: doc.data.nome_arquivo, mime: doc.data.mime };
  });
