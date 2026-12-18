import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/integrations/supabase/types";
import { validarGeometria } from "@/lib/geoespacial";
import { verificar } from "@/lib/conformidade.server";

const URL = process.env["VITE_SUPABASE_URL"] ?? process.env["SUPABASE_URL"];
const KEY = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_PUBLISHABLE_KEY"];
const SERVICE = process.env["SUPABASE_SERVICE_ROLE_KEY"];
const SENHA = process.env["SOYTRACE_DEMO_PASSWORD"];
type DB = SupabaseClient<Database>;
function client(key: string): DB {
  return createClient<Database>(URL ?? "", key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`)
          h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}
function ok<R extends { data: unknown; error: unknown }>(r: R): NonNullable<R["data"]> {
  if (r.error) throw r.error;
  if (r.data === null || r.data === undefined) throw new Error("resposta vazia");
  return r.data as NonNullable<R["data"]>;
}
vi.setConfig({ testTimeout: 90000 });

describe.skipIf(!URL || !KEY || !SERVICE || !SENHA)("conformidade ambiental: acesso por papel", () => {
  const admin = client(SERVICE ?? "");
  const contas: Record<string, DB> = {};
  const x = { lote: "", fazenda: "", talhao: "", produtor: "", area: "", verif: "", vImp: "", vTransp: "" };
  const paths: string[] = [];
  const ids: Record<string, string> = {};
  let dados: Awaited<ReturnType<typeof verificar>>;

  beforeAll(async () => {
    for (const p of ["produtor", "transportador", "armazem", "importador", "admin"]) {
      const c = client(KEY ?? "");
      ok(await c.auth.signInWithPassword({ email: `${p}@soytrace.demo`, password: SENHA ?? "" }));
      contas[p] = c;
      ids[p] = ok(await c.auth.getUser()).user!.id;
    }
    x.produtor = ids["produtor"]!;
    const f = ok(
      await contas["produtor"]!.from("fazendas")
        .insert({ produtor_id: x.produtor, nome: "Teste Conformidade", numero_car: "TESTE-CONF" })
        .select("id")
        .single(),
    );
    x.fazenda = f.id;
    x.talhao = ok(
      await contas["produtor"]!.from("talhoes").insert({ fazenda_id: f.id, nome: "Teste Conf" }).select("id").single(),
    ).id;
    x.lote = ok(
      await contas["produtor"]!.rpc("criar_lote", {
        _talhao_id: x.talhao,
        _safra: "2026/27",
        _volume_t: 10,
        _vinculos: [
          { papel: "transportador", identificador: "transportador@soytrace.demo" },
          { papel: "armazem", identificador: "armazem@soytrace.demo" },
          { papel: "importador", identificador: "importador@soytrace.demo" },
        ],
      }),
    );
    const vs = ok(await contas["produtor"]!.from("lote_vinculos").select("id,papel").eq("lote_id", x.lote));
    x.vImp = vs.find((v) => v.papel === "importador")!.id;
    x.vTransp = vs.find((v) => v.papel === "transportador")!.id;
    const geo = validarGeometria({
      type: "Polygon",
      coordinates: [
        [
          [-55, -12],
          [-54.99, -12],
          [-54.99, -12.01],
          [-55, -12.01],
          [-55, -12],
        ],
      ],
    });
    const path = `${x.lote}/${crypto.randomUUID()}/area.geojson`;
    ok(
      await contas["produtor"]!.storage
        .from("documentos")
        .upload(path, new TextEncoder().encode(JSON.stringify(geo.poligono)), { contentType: "application/geo+json" }),
    );
    paths.push(path);
    x.area = ok(
      await admin.rpc("registrar_documento", {
        _ator: x.produtor,
        _lote_id: x.lote,
        _path: path,
        _tipo: "area_declarada",
        _poligono: JSON.parse(JSON.stringify(geo.poligono)),
        _area_ha: geo.areaHa,
      }),
    );
    dados = await verificar(geo.poligono, geo.areaHa, x.area);
  }, 120000);

  afterAll(async () => {
    if (x.lote) await admin.from("verificacoes_desmatamento").delete().eq("lote_id", x.lote);
    if (paths.length) await admin.storage.from("documentos").remove(paths);
    if (x.talhao) await admin.from("talhoes").update({ documento_origem_id: null }).eq("id", x.talhao);
    if (x.lote) {
      await admin.from("documentos").delete().eq("lote_id", x.lote);
      await admin.from("eventos_rastreamento").delete().eq("lote_id", x.lote);
      await admin.from("lote_vinculos").delete().eq("lote_id", x.lote);
      await admin.from("lotes").delete().eq("id", x.lote);
    }
    if (x.talhao) await admin.from("talhoes").delete().eq("id", x.talhao);
    if (x.fazenda) await admin.from("fazendas").delete().eq("id", x.fazenda);
  }, 120000);

  const registrar = (ator: string) =>
    admin.rpc("registrar_verificacao", {
      _ator: ator,
      _lote_id: x.lote,
      _documento_id: x.area,
      _dados: JSON.parse(JSON.stringify(dados)),
    });
  const ler = async (p: string) =>
    ok(await contas[p]!.from("verificacoes_desmatamento").select("id,resultado,modo").eq("lote_id", x.lote));
  const selo = async (p: string) => ok(await contas[p]!.rpc("selo_conformidade", { _lotes: [x.lote] }));

  it("sem chaves do Copernicus o resultado é marcado como demonstração", () => {
    expect(process.env["COPERNICUS_CLIENT_ID"]).toBeUndefined();
    expect(dados.modo).toBe("demonstracao");
    expect(dados.prodes.consultado).toBe(false);
  });

  it("só o produtor do lote registra; ninguém chama o registro direto", async () => {
    for (const p of ["transportador", "armazem", "importador", "admin"])
      expect((await registrar(ids[p]!)).error?.message).toContain("NAO_AUTORIZADO");
    const direto = await contas["produtor"]!.rpc("registrar_verificacao", {
      _ator: x.produtor,
      _lote_id: x.lote,
      _documento_id: x.area,
      _dados: {},
    });
    expect(direto.error).not.toBeNull();
    x.verif = ok(await registrar(x.produtor));
    const linha = ok(await admin.from("verificacoes_desmatamento").select("*").eq("id", x.verif).single());
    expect(linha).toMatchObject({ modo: "demonstracao", documento_id: x.area, executado_por: x.produtor, lote_id: x.lote });
    expect(linha.poligono_declarado).not.toBeNull();
  });

  it("produtor e Admin leem o resultado; transportador e armazém só o selo", async () => {
    expect(await ler("produtor")).toHaveLength(1);
    expect(await ler("admin")).toHaveLength(1);
    for (const p of ["transportador", "armazem"]) {
      expect(await ler(p)).toEqual([]);
      expect(await selo(p)).toMatchObject([{ lote_id: x.lote, modo: "demonstracao", atual: true }]);
      const acesso = await contas[p]!.rpc("registrar_acesso_verificacao", { _verificacao_id: x.verif, _acao: "download" });
      expect(acesso.error?.message).toContain("NAO_AUTORIZADO");
    }
  });

  it("importador sem aceite não vê resultado nem selo; depois do aceite vê", async () => {
    expect(await ler("importador")).toEqual([]);
    expect(await selo("importador")).toEqual([]);
    const r = await contas["importador"]!.rpc("responder_convite", { _vinculo_id: x.vImp, _aceitar: true });
    expect(r.error).toBeNull();
    expect(await ler("importador")).toHaveLength(1);
    expect(await selo("importador")).toHaveLength(1);
  });

  it("ninguém insere, altera ou apaga uma verificação", async () => {
    for (const p of ["produtor", "importador", "admin"]) {
      const c = contas[p]!.from("verificacoes_desmatamento");
      expect((await c.insert({ talhao_id: x.talhao, lote_id: x.lote, resultado: "conforme" })).error).not.toBeNull();
      await c.update({ resultado: "conforme", modo: "real" }).eq("id", x.verif);
      await c.delete().eq("id", x.verif);
    }
    const linha = ok(await admin.from("verificacoes_desmatamento").select("resultado,modo").eq("id", x.verif).single());
    expect(linha).toEqual({ resultado: dados.resultado, modo: "demonstracao" });
  });

  it("o log registra a execução com o documento, a visualização e o download", async () => {
    for (const acao of ["visualizacao", "download"]) {
      const r = await contas["importador"]!.rpc("registrar_acesso_verificacao", { _verificacao_id: x.verif, _acao: acao });
      expect(r.error).toBeNull();
    }
    const log = ok(await contas["produtor"]!.rpc("lote_auditoria", { _lote_id: x.lote }));
    const exec = log.find((e) => e.acao === "verificacao_executada");
    expect(exec).toMatchObject({ papel: "produtor" });
    expect(exec?.documento).toContain("Área declarada: area.geojson (v1)");
    expect(log.filter((e) => e.documento === "Relatório de conformidade ambiental").map((e) => e.acao).sort()).toEqual([
      "download",
      "visualizacao",
    ]);
  });

  it("trocar ou excluir a área oficial deixa o selo desatualizado", async () => {
    ok(await contas["produtor"]!.rpc("excluir_documento", { _documento_id: x.area }).then((r) => ({ ...r, data: r.error ? null : true })));
    expect(await selo("produtor")).toMatchObject([{ atual: false }]);
    expect((await registrar(x.produtor)).error?.message).toContain("SEM_AREA_OFICIAL");
  });

  it("vínculo encerrado perde o selo e o resultado", async () => {
    for (const v of [x.vTransp, x.vImp]) {
      const r = await contas["produtor"]!.rpc("encerrar_vinculo", { _vinculo_id: v });
      expect(r.error).toBeNull();
    }
    expect(await selo("transportador")).toEqual([]);
    expect(await ler("importador")).toEqual([]);
    expect(await selo("importador")).toEqual([]);
  });
});
