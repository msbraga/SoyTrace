import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { AccountStatus, AppRole } from "@/lib/labels";
import type { Documento, DocFiltros } from "@/lib/documentos";
import type { Selo } from "@/lib/conformidade";

async function selos(ids: string[]) {
  const r = await supabase.rpc("selo_conformidade", { _lotes: ids });
  if (r.error) throw r.error;
  return new Map<string, Selo>(
    r.data.map((s) => [
      s.lote_id,
      { resultado: s.resultado, modo: s.modo, verificado_em: s.verificado_em, atual: s.atual } as Selo,
    ]),
  );
}

export type Me = Awaited<ReturnType<typeof buscarMe>>;

async function buscarMe() {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const user = data.user;
  const [perfil, papel] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", user.id).maybeSingle(),
  ]);
  if (perfil.error) throw perfil.error;
  if (papel.error) throw papel.error;
  return {
    userId: user.id,
    email: user.email ?? "",
    profile: perfil.data,
    role: (papel.data?.role ?? null) as AppRole | null,
    aprovado: perfil.data?.status === "aprovado",
  };
}

export const meQuery = queryOptions({ queryKey: ["me"], queryFn: buscarMe, staleTime: 30_000 });

export const LIMITE_LOTES = 200;

export const lotesQuery = queryOptions({
  queryKey: ["lotes"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("lotes")
      .select(
        "id, codigo, safra, volume_t, status_atual, qr_status, created_at, produtor_id, talhoes(nome, fazendas(nome, numero_car, municipio, uf))",
      )
      .order("created_at", { ascending: false })
      .order("id")
      .limit(LIMITE_LOTES);
    if (error) throw error;
    const [resumo, selo] = await Promise.all([
      supabase.rpc("resumo_documentacao", { _lotes: data.map((l) => l.id) }),
      selos(data.map((l) => l.id)),
    ]);
    if (resumo.error) throw resumo.error;
    return data.map((l) => ({
      ...l,
      selo: selo.get(l.id) ?? null,
      qr_status: resumo.data.find((r) => r.lote_id === l.id)?.qr_calculado ?? l.qr_status,
      faltantes: resumo.data.find((r) => r.lote_id === l.id)?.faltantes ?? [],
    }));
  },
});

export const meusVinculosQuery = (userId: string) =>
  queryOptions({
    queryKey: ["meus-vinculos", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("lote_vinculos")
        .select("id, lote_id, papel, etapa, status, aceite")
        .eq("user_id", userId)
        .eq("status", "ativo");
      if (error) throw error;
      return data;
    },
  });

export const convitesQuery = queryOptions({
  queryKey: ["convites"],
  queryFn: async () => {
    const { data, error } = await supabase.rpc("meus_convites");
    if (error) throw error;
    return data;
  },
});

export const loteQuery = (loteId: string) =>
  queryOptions({
    queryKey: ["lote", loteId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("lotes")
        .select(
          "id, codigo, safra, volume_t, status_atual, qr_status, created_at, produtor_id, talhoes(id, nome, area_ha, fazendas(nome, numero_car, municipio, uf))",
        )
        .eq("id", loteId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const [resumo, selo] = await Promise.all([
        supabase.rpc("resumo_documentacao", { _lotes: [loteId] }),
        selos([loteId]),
      ]);
      if (resumo.error) throw resumo.error;
      return {
        ...data,
        selo: selo.get(loteId) ?? null,
        qr_status: resumo.data[0]?.qr_calculado ?? data.qr_status,
        faltantes: resumo.data[0]?.faltantes ?? [],
      };
    },
  });

export const participantesQuery = (loteId: string) =>
  queryOptions({
    queryKey: ["lote", loteId, "participantes"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("lote_participantes", { _lote_id: loteId });
      if (error) throw error;
      return data;
    },
  });

export const eventosQuery = (loteId: string) =>
  queryOptions({
    queryKey: ["lote", loteId, "eventos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("eventos_rastreamento")
        .select("id, tipo_status, local_descricao, ocorrido_em")
        .eq("lote_id", loteId)
        .order("ocorrido_em", { ascending: false })
        .order("id")
        .limit(100);
      if (error) throw error;
      return data;
    },
  });

export const fazendasQuery = (userId: string) =>
  queryOptions({
    queryKey: ["fazendas", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fazendas")
        .select("id, nome, numero_car, municipio, uf, talhoes(id, nome, area_ha)")
        .eq("produtor_id", userId)
        .order("nome")
        .order("id");
      if (error) throw error;
      return data;
    },
  });

export const contasQuery = (status: AccountStatus) =>
  queryOptions({
    queryKey: ["admin-contas", status],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select(
          "id, nome, email, empresa, documento, tipo_documento, pais, telefone, status, created_at, aprovado_em",
        )
        .eq("status", status)
        .order("created_at", { ascending: false })
        .order("id")
        .limit(200);
      if (error) throw error;
      const ids = data.map((p) => p.id);
      const papeis = new Map<string, AppRole>();
      if (ids.length > 0) {
        const r = await supabase.from("user_roles").select("user_id, role").in("user_id", ids);
        if (r.error) throw r.error;
        for (const linha of r.data) papeis.set(linha.user_id, linha.role);
      }
      return data.map((p) => ({ ...p, role: papeis.get(p.id) ?? null }));
    },
  });

export const pendentesCountQuery = queryOptions({
  queryKey: ["admin-contas", "pendentes-count"],
  queryFn: async () => {
    const { count, error } = await supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("status", "pendente");
    if (error) throw error;
    return count ?? 0;
  },
});

export const documentosQuery = (f: DocFiltros) =>
  queryOptions({
    queryKey: ["documentos", f],
    staleTime: 0,
    queryFn: async () => {
      const r = await supabase.rpc("listar_documentos", {
        ...(f.lote ? { _lote: f.lote } : {}),
        _tipo: f.tipo ?? "",
        _status: f.status ?? "",
        ...(f.de ? { _de: f.de } : {}),
        ...(f.ate ? { _ate: f.ate } : {}),
        _pagina: Math.max(1, Math.floor(f.pagina ?? 1)),
      });
      if (r.error) throw r.error;
      return {
        mais: r.data.length > 30,
        documentos: r.data
          .slice(0, 30)
          .map((r) => ({
            ...(r.documento as unknown as Omit<Documento, "vigente" | "codigo">),
            vigente: r.vigente,
            codigo: r.codigo,
          })),
      };
    },
  });

export const auditoriaQuery = (loteId: string, pagina = 1) =>
  queryOptions({
    queryKey: ["auditoria", loteId, pagina],
    staleTime: 0,
    queryFn: async () => {
      const r = await supabase.rpc("lote_auditoria", { _lote_id: loteId, _pagina: pagina });
      if (r.error) throw r.error;
      return { mais: r.data.length > 30, entradas: r.data.slice(0, 30) };
    },
  });

export const verificacoesQuery = (loteId: string) =>
  queryOptions({
    queryKey: ["conformidade", loteId],
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("verificacoes_desmatamento")
        .select("id, verificado_em, resultado, modo, pct_divergente")
        .eq("lote_id", loteId)
        .order("verificado_em", { ascending: false })
        .order("id")
        .limit(20);
      if (error) throw error;
      return data;
    },
  });

export const verificacaoQuery = (id: string) =>
  queryOptions({
    queryKey: ["conformidade", "verificacao", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("verificacoes_desmatamento")
        .select("*, documentos(titulo, nome_arquivo, versao, oficial, excluido_em)")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
