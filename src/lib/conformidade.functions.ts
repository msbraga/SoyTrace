import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Geo } from "./conformidade";

export const configuracaoConformidade = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { chaves } = await import("./conformidade.server");
    return chaves();
  });

export const executarVerificacao = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ loteId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const lote = await context.supabase
      .from("lotes")
      .select("id,produtor_id")
      .eq("id", data.loteId)
      .maybeSingle();
    if (lote.error || lote.data?.produtor_id !== context.userId) throw new Error("NAO_AUTORIZADO");
    const doc = await context.supabase
      .from("documentos")
      .select("id,poligono,area_ha")
      .eq("lote_id", data.loteId)
      .eq("tipo", "area_declarada")
      .eq("oficial", true)
      .is("excluido_em", null)
      .limit(1);
    const oficial = doc.data?.[0];
    if (doc.error || !oficial?.poligono || !oficial.area_ha) throw new Error("SEM_AREA_OFICIAL");
    const { verificar } = await import("./conformidade.server");
    const dados = await verificar(
      oficial.poligono as unknown as Geo,
      Number(oficial.area_ha),
      oficial.id,
    );
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const r = await supabaseAdmin.rpc("registrar_verificacao", {
      _ator: context.userId,
      _lote_id: data.loteId,
      _documento_id: oficial.id,
      _dados: JSON.parse(JSON.stringify(dados)),
    });
    if (r.error) throw new Error(r.error.message);
    return { id: r.data, modo: dados.modo, resultado: dados.resultado };
  });
