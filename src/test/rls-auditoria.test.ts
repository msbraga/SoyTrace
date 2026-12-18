import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { Database } from "@/integrations/supabase/types";

/**
 * Auditoria das regras de acesso, tabela por tabela, com um lote temporário de um segundo produtor.
 * Cria e remove os próprios dados. Só roda com a senha das contas de demonstração e a chave de serviço:
 *   SOYTRACE_DEMO_PASSWORD=... bunx vitest run src/test/rls-auditoria.test.ts
 */
type DB = SupabaseClient<Database>;
const URL = process.env["VITE_SUPABASE_URL"] ?? process.env["SUPABASE_URL"];
const KEY = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_PUBLISHABLE_KEY"];
const SERVICE = process.env["SUPABASE_SERVICE_ROLE_KEY"];
const SENHA = process.env["SOYTRACE_DEMO_PASSWORD"];

const DEMO = {
  produtor: "8fa28871-d02d-427e-aab2-995f78cc33c8",
  transportador: "9c1a9247-237b-480b-8806-0613f061c42c",
  armazem: "62edeb04-8028-47e1-bd62-881ac4eeca8d",
  importador: "abca008e-f7c5-4912-8272-421c4a568c78",
  admin: "73db0cfc-cdb9-45ec-a064-f7250a1952e7",
} as const;
const LOTE_1 = "c0000000-0000-4000-8000-000000000001";
const LOTE_2 = "c0000000-0000-4000-8000-000000000002";
const TALHAO_1 = "b0000000-0000-4000-8000-000000000001";
const FAZENDA_1 = "a0000000-0000-4000-8000-000000000001";
vi.setConfig({ testTimeout: 90_000 });
const SUFIXO = Math.random().toString(36).slice(2, 10);

function novoCliente(chave: string): DB {
  const opaca = chave.startsWith("sb_");
  return createClient<Database>(URL ?? "", chave, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (opaca && headers.get("Authorization") === `Bearer ${chave}`) headers.delete("Authorization");
        headers.set("apikey", chave);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

async function entrar(email: string): Promise<DB> {
  const c = novoCliente(KEY ?? "");
  const { error } = await c.auth.signInWithPassword({ email, password: SENHA ?? "" });
  if (error) throw error;
  return c;
}

type Alvo = { lote: string; talhao: string; fazenda: string; viagem: string | null };
type Visao = Record<"lotes" | "eventos" | "vinculos" | "documentos" | "viagens" | "posicoes" | "verificacoes" | "talhoes" | "fazendas" | "participantes", number>;

/** Quantas linhas de cada tabela o usuário enxerga para um lote. */
async function visao(c: DB, a: Alvo): Promise<Visao> {
  const [lotes, eventos, vinculos, documentos, viagens, posicoes, verificacoes, talhoes, fazendas, participantes] = await Promise.all([
    c.from("lotes").select("id").eq("id", a.lote),
    c.from("eventos_rastreamento").select("id").eq("lote_id", a.lote),
    c.from("lote_vinculos").select("id").eq("lote_id", a.lote),
    c.from("documentos").select("id").eq("lote_id", a.lote),
    c.from("viagens").select("id").eq("lote_id", a.lote),
    a.viagem ? c.from("posicoes").select("id").eq("viagem_id", a.viagem) : Promise.resolve({ data: [], error: null }),
    c.from("verificacoes_desmatamento").select("id").eq("talhao_id", a.talhao),
    c.from("talhoes").select("id").eq("id", a.talhao),
    c.from("fazendas").select("id").eq("id", a.fazenda),
    c.rpc("lote_participantes", { _lote_id: a.lote }),
  ]);
  const n = (r: { data: unknown[] | null; error: unknown }): number => {
    if (r.error) throw r.error;
    return r.data?.length ?? 0;
  };
  return {
    lotes: n(lotes),
    eventos: n(eventos),
    vinculos: n(vinculos),
    documentos: n(documentos),
    viagens: n(viagens),
    posicoes: n(posicoes),
    verificacoes: n(verificacoes),
    talhoes: n(talhoes),
    fazendas: n(fazendas),
    participantes: n(participantes),
  };
}

const NADA: Visao = { lotes: 0, eventos: 0, vinculos: 0, documentos: 0, viagens: 0, posicoes: 0, verificacoes: 0, talhoes: 0, fazendas: 0, participantes: 0 };

describe.skipIf(!URL || !KEY || !SERVICE || !SENHA)("auditoria de RLS, tabela por tabela", () => {
  const servico = novoCliente(SERVICE ?? "");
  const emails = {
    produtor2: `rls-produtor2-${SUFIXO}@soytrace.test`,
    transp2: `rls-transp2-${SUFIXO}@soytrace.test`,
    admin2: `rls-admin2-${SUFIXO}@soytrace.test`,
  };
  const ids = { produtor2: "", transp2: "", admin2: "" };
  const x: Alvo = { lote: "", talhao: "", fazenda: "", viagem: null };
  const vinc = { transportador: "", armazem: "", importador: "", transp2: "" };
  let produtor2: DB;

  async function criarConta(email: string, meta: Record<string, string>): Promise<string> {
    const { data, error } = await servico.auth.admin.createUser({ email, password: SENHA ?? "", email_confirm: true, user_metadata: meta });
    if (error || !data.user) throw error ?? new Error("conta não criada");
    const ap = await servico.from("profiles").update({ status: "aprovado" }).eq("id", data.user.id);
    if (ap.error) throw ap.error;
    return data.user.id;
  }

  beforeAll(async () => {
    ids.produtor2 = await criarConta(emails.produtor2, { role: "produtor", nome: "Produtor Dois", empresa: "Fazenda Vizinha", documento: `RLSP${SUFIXO}`, tipo_documento: "tax_id" });
    ids.transp2 = await criarConta(emails.transp2, { role: "transportador", nome: "Transp Dois", empresa: "Transp Dois Ltda", documento: `RLST${SUFIXO}`, tipo_documento: "tax_id" });
    ids.admin2 = await criarConta(emails.admin2, { nome: "Admin Dois", empresa: "SoyTrace" });
    const papel = await servico.from("user_roles").insert({ user_id: ids.admin2, role: "admin" });
    if (papel.error) throw papel.error;

    produtor2 = await entrar(emails.produtor2);
    const fz = await produtor2.from("fazendas").insert({ produtor_id: ids.produtor2, nome: "Fazenda Vizinha", numero_car: `TESTE-RLS-${SUFIXO}` }).select("id").single();
    if (fz.error) throw fz.error;
    x.fazenda = fz.data.id;
    const tl = await produtor2.from("talhoes").insert({ fazenda_id: x.fazenda, nome: "Talhão Vizinho" }).select("id").single();
    if (tl.error) throw tl.error;
    x.talhao = tl.data.id;
    const lote = await produtor2.rpc("criar_lote", {
      _talhao_id: x.talhao,
      _safra: "2025/26",
      _volume_t: 100,
      _vinculos: [
        { papel: "transportador", identificador: "transportador@soytrace.demo", etapa: "t" },
        { papel: "transportador", identificador: emails.transp2, etapa: "t2" },
        { papel: "armazem", identificador: "armazem@soytrace.demo", etapa: "a" },
        { papel: "importador", identificador: "importador@soytrace.demo", etapa: "i" },
      ],
    });
    if (lote.error) throw lote.error;
    x.lote = lote.data;

    const vs = await produtor2.from("lote_vinculos").select("id, user_id").eq("lote_id", x.lote);
    if (vs.error) throw vs.error;
    const de = (u: string) => vs.data.find((v) => v.user_id === u)?.id ?? "";
    vinc.transportador = de(DEMO.transportador);
    vinc.armazem = de(DEMO.armazem);
    vinc.importador = de(DEMO.importador);
    vinc.transp2 = de(ids.transp2);

    const doc = await servico.from("documentos").insert({ lote_id: x.lote, tipo: "nota_fiscal", arquivo_path: `${x.lote}/teste.pdf`, enviado_por: ids.produtor2 });
    if (doc.error) throw doc.error;
    const vg = await servico.from("viagens").insert({ lote_id: x.lote, transportador_id: DEMO.transportador, vinculo_id: vinc.transportador }).select("id").single();
    if (vg.error) throw vg.error;
    x.viagem = vg.data.id;
    const pos = await servico.from("posicoes").insert({ viagem_id: x.viagem, lat: -12.5, lng: -55.7 });
    if (pos.error) throw pos.error;
    const ver = await servico.from("verificacoes_desmatamento").insert({ talhao_id: x.talhao, lote_id: x.lote, resultado: "conforme" });
    if (ver.error) throw ver.error;
  }, 120_000);

  afterAll(async () => {
    if (x.viagem) await servico.from("posicoes").delete().eq("viagem_id", x.viagem);
    if (x.lote) {
      await servico.from("viagens").delete().eq("lote_id", x.lote);
      await servico.from("documentos").delete().eq("lote_id", x.lote);
      await servico.from("eventos_rastreamento").delete().eq("lote_id", x.lote);
      await servico.from("lote_vinculos").delete().eq("lote_id", x.lote);
      await servico.from("lotes").delete().eq("id", x.lote);
    }
    if (x.talhao) {
      await servico.from("verificacoes_desmatamento").delete().eq("talhao_id", x.talhao);
      await servico.from("talhoes").delete().eq("id", x.talhao);
    }
    if (x.fazenda) await servico.from("fazendas").delete().eq("id", x.fazenda);
    for (const id of Object.values(ids)) if (id) await servico.auth.admin.deleteUser(id);
  }, 120_000);

  it("(3) um produtor não vê nada do lote de outro produtor", async () => {
    const produtor1 = await entrar("produtor@soytrace.demo");
    expect(await visao(produtor1, x)).toEqual(NADA);
    const documentosAlheios = await produtor1.rpc("listar_documentos", { _lote: x.lote });
    expect(documentosAlheios.data ?? []).toEqual([]);
    const logAlheio = await produtor1.rpc("lote_auditoria", { _lote_id: x.lote });
    expect(logAlheio.data ?? []).toEqual([]);
    expect(await visao(produtor2, { lote: LOTE_1, talhao: TALHAO_1, fazenda: FAZENDA_1, viagem: null })).toEqual(NADA);
    const meus = await produtor2.from("lotes").select("id");
    expect(meus.data?.map((l) => l.id)).toEqual([x.lote]);
    const dele = await produtor1.from("lotes").select("id").order("id");
    expect(dele.data?.map((l) => l.id)).toEqual([LOTE_1, LOTE_2]);
    const fazendas = await produtor2.from("fazendas").select("id");
    expect(fazendas.data?.map((f) => f.id)).toEqual([x.fazenda]);
    const perfis = await produtor2.from("profiles").select("id");
    expect(perfis.data?.map((p) => p.id)).toEqual([ids.produtor2]);
    const mexer = await produtor2.from("lotes").update({ safra: "2030/31" }).eq("id", LOTE_1).select("id");
    expect(mexer.data ?? []).toEqual([]);
    const vincular = await produtor2.rpc("adicionar_vinculo", { _lote_id: LOTE_1, _identificador: emails.transp2, _papel: "transportador" });
    expect(vincular.error?.message).toContain("NAO_AUTORIZADO");
    const loteAlheio = await produtor2.rpc("criar_lote", { _talhao_id: TALHAO_1, _safra: "2025/26", _volume_t: 1 });
    expect(loteAlheio.error?.message).toContain("TALHAO_INVALIDO");
  });

  it("(4) importador sem aceite só vê o convite, nunca o lote", async () => {
    const importador = await entrar("importador@soytrace.demo");
    expect(await visao(importador, x)).toEqual({ ...NADA, vinculos: 1 });
    const convites = await importador.rpc("meus_convites");
    expect(convites.data?.map((c) => c.lote_id)).toContain(x.lote);
    const evento = await importador.from("eventos_rastreamento").insert({ lote_id: x.lote, tipo_status: "entregue", registrado_por: DEMO.importador });
    expect(evento.error).not.toBeNull();
    const forcar = await importador.from("lote_vinculos").update({ aceite: "aceito" }).eq("id", vinc.importador);
    expect(forcar.error).not.toBeNull();
    const transportador = await entrar("transportador@soytrace.demo");
    const aceitarPorOutro = await transportador.rpc("responder_convite", { _vinculo_id: vinc.importador, _aceitar: true });
    expect(aceitarPorOutro.error?.message).toContain("CONVITE_NAO_ENCONTRADO");
    expect(await visao(importador, x)).toEqual({ ...NADA, vinculos: 1 });
  });

  it("(1) cada papel vinculado lê o lote; os demais lotes continuam invisíveis", async () => {
    const completo: Visao = { lotes: 1, eventos: 1, vinculos: 1, documentos: 1, viagens: 1, posicoes: 1, verificacoes: 1, talhoes: 1, fazendas: 1, participantes: 5 };
    const transportador = await entrar("transportador@soytrace.demo");
    const armazem = await entrar("armazem@soytrace.demo");
    // transportador e armazém veem apenas o selo de conformidade, não a verificação
    expect(await visao(transportador, x)).toEqual({ ...completo, verificacoes: 0 });
    expect(await visao(armazem, x)).toEqual({ ...completo, verificacoes: 0 });
    expect(await visao(produtor2, x)).toEqual({ ...completo, vinculos: 4 });
    expect((await transportador.from("lotes").select("id").order("id")).data?.map((l) => l.id).sort()).toEqual([LOTE_1, x.lote].sort());
    expect((await armazem.from("lotes").select("id")).data?.map((l) => l.id).sort()).toEqual([LOTE_2, x.lote].sort());
    const importador = await entrar("importador@soytrace.demo");
    const aceitar = await importador.rpc("responder_convite", { _vinculo_id: vinc.importador, _aceitar: true });
    expect(aceitar.error).toBeNull();
    expect(await visao(importador, x)).toEqual(completo);
    const encerrarAlheio = await transportador.rpc("encerrar_vinculo", { _vinculo_id: vinc.armazem });
    expect(encerrarAlheio.error?.message).toContain("VINCULO_NAO_ENCONTRADO");
  });

  it("(5) vínculo encerrado deixa de dar acesso de leitura e de escrita", async () => {
    for (const v of [vinc.transportador, vinc.armazem, vinc.importador]) {
      const r = await produtor2.rpc("encerrar_vinculo", { _vinculo_id: v });
      expect(r.error).toBeNull();
    }
    const transportador = await entrar("transportador@soytrace.demo");
    expect(await visao(transportador, x)).toEqual(NADA);
    expect(await visao(await entrar("armazem@soytrace.demo"), x)).toEqual(NADA);
    expect(await visao(await entrar("importador@soytrace.demo"), x)).toEqual(NADA);
    const evento = await transportador.from("eventos_rastreamento").insert({ lote_id: x.lote, tipo_status: "entregue", registrado_por: DEMO.transportador });
    expect(evento.error).not.toBeNull();
    const viagem = await transportador.from("viagens").insert({ lote_id: x.lote, transportador_id: DEMO.transportador });
    expect(viagem.error).not.toBeNull();
    const posicao = await transportador.from("posicoes").insert({ viagem_id: x.viagem ?? "", lat: 0, lng: 0 });
    expect(posicao.error).not.toBeNull();
    const documento = await transportador.from("documentos").insert({ lote_id: x.lote, tipo: "x", arquivo_path: "x", enviado_por: DEMO.transportador });
    expect(documento.error).not.toBeNull();
    const fim = await transportador.from("viagens").update({ fim: new Date().toISOString() }).eq("id", x.viagem ?? "").select("id");
    expect(fim.data ?? []).toEqual([]);
    const historico = await produtor2.from("lote_vinculos").select("id").eq("lote_id", x.lote).eq("status", "encerrado");
    expect(historico.data?.length).toBe(3);
  });

  it("conta rejeitada perde o acesso mesmo com vínculo ativo", async () => {
    const transp2 = await entrar(emails.transp2);
    expect((await visao(transp2, x)).lotes).toBe(1);
    const rej = await servico.from("profiles").update({ status: "rejeitado" }).eq("id", ids.transp2);
    expect(rej.error).toBeNull();
    expect(await visao(transp2, x)).toEqual(NADA);
  });

  it("(2) nenhum usuário altera o próprio papel", async () => {
    const contas: [string, string, string][] = [
      ["produtor@soytrace.demo", DEMO.produtor, "produtor"],
      ["transportador@soytrace.demo", DEMO.transportador, "transportador"],
      ["armazem@soytrace.demo", DEMO.armazem, "armazem"],
      ["importador@soytrace.demo", DEMO.importador, "importador"],
      ["admin@soytrace.demo", DEMO.admin, "admin"],
      [emails.produtor2, ids.produtor2, "produtor"],
    ];
    for (const [email, id, papel] of contas) {
      const c = await entrar(email);
      const novo = papel === "admin" ? "produtor" : "admin";
      expect((await c.from("user_roles").update({ role: novo }).eq("user_id", id)).error, email).not.toBeNull();
      expect((await c.from("user_roles").insert({ user_id: id, role: novo })).error, email).not.toBeNull();
      expect((await c.from("user_roles").delete().eq("user_id", id)).error, email).not.toBeNull();
      const atual = await c.from("user_roles").select("role").eq("user_id", id);
      expect(atual.data?.map((r) => r.role), email).toEqual([papel]);
    }
    await produtor2.auth.updateUser({ data: { role: "admin" } });
    const depois = await servico.from("user_roles").select("role").eq("user_id", ids.produtor2);
    expect(depois.data?.map((r) => r.role)).toEqual(["produtor"]);
    const alheio = await produtor2.from("user_roles").select("role").eq("user_id", DEMO.admin);
    expect(alheio.data ?? []).toEqual([]);
    const sondaPapel = await produtor2.rpc("has_role", { _user_id: DEMO.admin, _role: "admin" });
    expect(sondaPapel.data).not.toBe(true);
    const sondaStatus = await produtor2.rpc("is_approved", { _user_id: DEMO.transportador });
    expect(sondaStatus.data).not.toBe(true);
  });

  it("Admin rejeitado deixa de ler e de aprovar", async () => {
    const admin2 = await entrar(emails.admin2);
    expect((await admin2.from("lotes").select("id").eq("id", LOTE_1)).data?.length).toBe(1);
    const rej = await servico.from("profiles").update({ status: "rejeitado" }).eq("id", ids.admin2);
    expect(rej.error).toBeNull();
    expect((await admin2.from("lotes").select("id")).data ?? []).toEqual([]);
    expect((await admin2.from("profiles").select("id")).data?.map((p) => p.id)).toEqual([ids.admin2]);
    expect((await admin2.from("user_roles").select("user_id")).data?.map((r) => r.user_id)).toEqual([ids.admin2]);
    expect((await admin2.from("audit_log").select("id").limit(1)).data ?? []).toEqual([]);
    expect((await admin2.from("lote_vinculos").select("id")).data ?? []).toEqual([]);
    expect((await admin2.rpc("lote_participantes", { _lote_id: LOTE_1 })).data ?? []).toEqual([]);
    const aprovar = await admin2.rpc("admin_definir_status", { _user_id: ids.transp2, _status: "aprovado" });
    expect(aprovar.error?.message).toContain("NAO_AUTORIZADO");
  });
});
