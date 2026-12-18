import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import type { Database } from "@/integrations/supabase/types";

/**
 * Testa o isolamento entre contas direto no backend, com as contas de demonstração.
 * Só roda quando SOYTRACE_DEMO_PASSWORD está definido:
 *   SOYTRACE_DEMO_PASSWORD=... bunx vitest run src/test/isolamento.test.ts
 */
const URL = process.env["VITE_SUPABASE_URL"] ?? process.env["SUPABASE_URL"];
const KEY = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_PUBLISHABLE_KEY"];
const SENHA = process.env["SOYTRACE_DEMO_PASSWORD"];
const LOTE_1 = "c0000000-0000-4000-8000-000000000001";
const LOTE_2 = "c0000000-0000-4000-8000-000000000002";

function cliente(): SupabaseClient<Database> {
  return createClient<Database>(URL ?? "", KEY ?? "", { auth: { persistSession: false, autoRefreshToken: false } });
}

async function entrar(papel: string): Promise<SupabaseClient<Database>> {
  const c = cliente();
  const { error } = await c.auth.signInWithPassword({ email: `${papel}@soytrace.demo`, password: SENHA ?? "" });
  if (error) throw error;
  return c;
}

async function lotesDemo(c: SupabaseClient<Database>): Promise<string[]> {
  const { data, error } = await c.from("lotes").select("id").in("id", [LOTE_1, LOTE_2]).order("id");
  if (error) throw error;
  return data.map((l) => l.id);
}

describe.skipIf(!URL || !KEY || !SENHA)("isolamento entre contas", () => {
  it("produtor vê os dois lotes que produziu", async () => {
    expect(await lotesDemo(await entrar("produtor"))).toEqual([LOTE_1, LOTE_2]);
  });

  it("transportador vê apenas a carga designada", async () => {
    expect(await lotesDemo(await entrar("transportador"))).toEqual([LOTE_1]);
  });

  it("armazém vê apenas o lote designado", async () => {
    expect(await lotesDemo(await entrar("armazem"))).toEqual([LOTE_2]);
  });

  it("importador vê apenas o lote comprado", async () => {
    expect(await lotesDemo(await entrar("importador"))).toEqual([LOTE_1]);
  });

  it("nenhuma consulta devolve dados de lote não vinculado", async () => {
    const c = await entrar("transportador");
    const [lote, eventos, vinculos, documentos, viagens, participantes] = await Promise.all([
      c.from("lotes").select("id").eq("id", LOTE_2),
      c.from("eventos_rastreamento").select("id").eq("lote_id", LOTE_2),
      c.from("lote_vinculos").select("id").eq("lote_id", LOTE_2),
      c.from("documentos").select("id").eq("lote_id", LOTE_2),
      c.from("viagens").select("id").eq("lote_id", LOTE_2),
      c.rpc("lote_participantes", { _lote_id: LOTE_2 }),
    ]);
    for (const r of [lote, eventos, vinculos, documentos, viagens, participantes]) {
      expect(r.error).toBeNull();
      expect(r.data).toEqual([]);
    }
    const talhoes = await c.from("talhoes").select("id").in("id", ["b0000000-0000-4000-8000-000000000001", "b0000000-0000-4000-8000-000000000002"]);
    expect(talhoes.data?.map((t) => t.id)).toEqual(["b0000000-0000-4000-8000-000000000001"]);
  });

  it("participante não lê o perfil de outros usuários", async () => {
    const c = await entrar("armazem");
    const { data } = await c.from("profiles").select("email");
    expect(data?.map((p) => p.email)).toEqual(["armazem@soytrace.demo"]);
  });

  it("visitante sem login não lê nada", async () => {
    const c = cliente();
    const [lotes, perfis] = await Promise.all([c.from("lotes").select("id"), c.from("profiles").select("id")]);
    expect(lotes.data ?? []).toEqual([]);
    expect(perfis.data ?? []).toEqual([]);
  });

  it("usuário não altera o próprio papel nem a situação da conta", async () => {
    const c = await entrar("transportador");
    const { data: sessao } = await c.auth.getUser();
    const id = sessao.user?.id ?? "";
    const papel = await c.from("user_roles").update({ role: "admin" }).eq("user_id", id).select();
    expect(papel.error ?? (papel.data?.length === 0 ? "sem efeito" : null)).not.toBeNull();
    const novoPapel = await c.from("user_roles").insert({ user_id: id, role: "admin" });
    expect(novoPapel.error).not.toBeNull();
    const status = await c.from("profiles").update({ status: "pendente" }).eq("id", id);
    expect(status.error).not.toBeNull();
    const aprovar = await c.rpc("admin_definir_status", { _user_id: id, _status: "aprovado" });
    expect(aprovar.error?.message).toContain("NAO_AUTORIZADO");
    const atual = await c.from("user_roles").select("role").eq("user_id", id).single();
    expect(atual.data?.role).toBe("transportador");
    const perfil = await c.from("profiles").select("status").eq("id", id).single();
    expect(perfil.data?.status).toBe("aprovado");
  });

  it("produtor não altera o token do QR nem o status atual do lote", async () => {
    const c = await entrar("produtor");
    const token = await c.from("lotes").update({ qr_token: "adivinhavel" }).eq("id", LOTE_2);
    expect(token.error).not.toBeNull();
    const status = await c.from("lotes").update({ status_atual: "entregue" }).eq("id", LOTE_2);
    expect(status.error).not.toBeNull();
    const vinculo = await c.from("lote_vinculos").update({ status: "encerrado" }).eq("lote_id", LOTE_2);
    expect(vinculo.error).not.toBeNull();
  });

  it("só o produtor cria lote e vínculos", async () => {
    const c = await entrar("importador");
    const criar = await c.rpc("criar_lote", { _talhao_id: "b0000000-0000-4000-8000-000000000001", _safra: "2025/26", _volume_t: 10 });
    expect(criar.error?.message).toContain("NAO_AUTORIZADO");
    const vincular = await c.rpc("adicionar_vinculo", { _lote_id: LOTE_1, _identificador: "armazem@soytrace.demo", _papel: "armazem" });
    expect(vincular.error?.message).toContain("NAO_AUTORIZADO");
    const direto = await c.from("lotes").insert({ produtor_id: "8fa28871-d02d-427e-aab2-995f78cc33c8", talhao_id: "b0000000-0000-4000-8000-000000000001", safra: "2025/26", volume_t: 10 });
    expect(direto.error).not.toBeNull();
  });

  it("log de auditoria é só do Admin e somente inserção", async () => {
    const produtor = await entrar("produtor");
    const leitura = await produtor.from("audit_log").select("id").limit(1);
    expect(leitura.data ?? []).toEqual([]);
    const escrita = await produtor.from("audit_log").insert({ acao: "X", tabela: "x" });
    expect(escrita.error).not.toBeNull();
    const admin = await entrar("admin");
    const tudo = await admin.from("audit_log").select("id").limit(1);
    expect(tudo.data?.length).toBe(1);
    const apagar = await admin.from("audit_log").delete().gt("id", 0);
    expect(apagar.error).not.toBeNull();
  });
});
