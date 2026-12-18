import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import type { Database } from "@/integrations/supabase/types";
import { validarGeometria } from "@/lib/geoespacial";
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
function semErro(r: { error: unknown }): void {
  if (r.error) throw r.error;
}
vi.setConfig({ testTimeout: 90000 });
describe.skipIf(!URL || !KEY || !SERVICE || !SENHA)(
  "documentos: RLS, Storage, QR e auditoria",
  () => {
    const admin = client(SERVICE ?? "");
    const contas: Record<string, DB> = {};
    const x = {
      lote: "",
      fazenda: "",
      talhao: "",
      produtor: "",
      importador: "",
      transp: "",
      area: "",
      nota: "",
      cert: "",
    };
    const paths: string[] = [];
    async function registrar(tipo: string, validade?: string) {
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
      const path = `${x.lote}/${crypto.randomUUID()}/${tipo === "area_declarada" ? "area.geojson" : "teste.png"}`;
      const png = Uint8Array.from(
        atob(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
        ),
        (c) => c.charCodeAt(0),
      );
      const b =
        tipo === "area_declarada" ? new TextEncoder().encode(JSON.stringify(geo.poligono)) : png;
      ok(
        await contas["produtor"]!.storage.from("documentos").upload(path, b, {
          contentType: tipo === "area_declarada" ? "application/geo+json" : "image/png",
        }),
      );
      paths.push(path);
      return ok(
        await admin.rpc("registrar_documento", {
          _ator: x.produtor,
          _lote_id: x.lote,
          _path: path,
          _tipo: tipo,
          ...(validade ? { _validade: validade } : {}),
          ...(tipo === "area_declarada"
            ? { _poligono: JSON.parse(JSON.stringify(geo.poligono)), _area_ha: geo.areaHa }
            : {}),
        }),
      );
    }
    beforeAll(async () => {
      for (const p of ["produtor", "transportador", "armazem", "importador", "admin"]) {
        const c = client(KEY ?? "");
        ok(await c.auth.signInWithPassword({ email: `${p}@soytrace.demo`, password: SENHA ?? "" }));
        contas[p] = c;
      }
      x.produtor = ok(await contas["produtor"]!.auth.getUser()).user!.id;
      const f = ok(
        await contas["produtor"]!.from("fazendas")
          .insert({ produtor_id: x.produtor, nome: "Teste Documentos", numero_car: "TESTE-DOC" })
          .select("id")
          .single(),
      );
      x.fazenda = f.id;
      x.talhao = ok(
        await contas["produtor"]!.from("talhoes")
          .insert({ fazenda_id: f.id, nome: "Teste Docs" })
          .select("id")
          .single(),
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
      const vs = ok(
        await contas["produtor"]!.from("lote_vinculos").select("id,papel").eq("lote_id", x.lote),
      );
      x.importador = vs.find((v) => v.papel === "importador")!.id;
      x.transp = vs.find((v) => v.papel === "transportador")!.id;
      x.area = await registrar("area_declarada");
      x.nota = await registrar("nota_fiscal");
    }, 120000);
    afterAll(async () => {
      if (paths.length) await admin.storage.from("documentos").remove(paths);
      if (x.talhao)
        await admin.from("talhoes").update({ documento_origem_id: null }).eq("id", x.talhao);
      if (x.lote) {
        await admin.from("documentos").delete().eq("lote_id", x.lote);
        await admin.from("eventos_rastreamento").delete().eq("lote_id", x.lote);
        await admin.from("lote_vinculos").delete().eq("lote_id", x.lote);
        await admin.from("lotes").delete().eq("id", x.lote);
      }
      if (x.talhao) await admin.from("talhoes").delete().eq("id", x.talhao);
      if (x.fazenda) await admin.from("fazendas").delete().eq("id", x.fazenda);
    }, 120000);
    it("QR ativa só com três obrigatórios", async () => {
      expect(
        ok(await contas["produtor"]!.rpc("resumo_documentacao", { _lotes: [x.lote] }))[0]
          ?.qr_calculado,
      ).toBe("rascunho");
      x.cert = await registrar("certificado_fitossanitario");
      expect(
        ok(await contas["produtor"]!.from("lotes").select("qr_status").eq("id", x.lote).single())
          .qr_status,
      ).toBe("ativo");
    });
    it("finalizações simultâneas são idempotentes para o mesmo arquivo", async () => {
      const args = { _ator: x.produtor, _lote_id: x.lote, _path: paths[1]!, _tipo: "nota_fiscal" };
      const resultados = await Promise.all([
        admin.rpc("registrar_documento", args),
        admin.rpc("registrar_documento", args),
      ]);
      expect(resultados.map(ok)).toEqual([x.nota, x.nota]);
      expect(
        ok(await admin.from("documentos").select("id").eq("arquivo_path", paths[1]!)),
      ).toHaveLength(1);
    });
    it("todos os papéis vinculados leem; sem aceite não lê documentos nem log", async () => {
      for (const p of ["produtor", "transportador", "armazem"])
        expect(
          ok(await contas[p]!.from("documentos").select("id").eq("lote_id", x.lote)).length,
        ).toBe(3);
      expect(
        ok(await contas["importador"]!.from("documentos").select("id").eq("lote_id", x.lote)),
      ).toEqual([]);
      expect(ok(await contas["importador"]!.rpc("lote_auditoria", { _lote_id: x.lote }))).toEqual(
        [],
      );
      expect(
        (
          await contas["importador"]!.rpc("acessar_documento", {
            _documento_id: x.area,
            _acao: "visualizacao",
          })
        ).error,
      ).not.toBeNull();
      semErro(
        await contas["importador"]!.rpc("responder_convite", {
          _vinculo_id: x.importador,
          _aceitar: true,
        }),
      );
      expect(
        ok(await contas["importador"]!.from("documentos").select("id").eq("lote_id", x.lote))
          .length,
      ).toBe(3);
    });
    it("transportador abre mas não pede download; Storage direto bloqueado para todos", async () => {
      expect(
        ok(
          await contas["transportador"]!.rpc("acessar_documento", {
            _documento_id: x.nota,
            _acao: "visualizacao",
          }),
        ),
      ).toBeTruthy();
      expect(
        (
          await contas["transportador"]!.rpc("acessar_documento", {
            _documento_id: x.nota,
            _acao: "download",
          })
        ).error,
      ).not.toBeNull();
      for (const p of Object.keys(contas)) {
        expect(
          (await contas[p]!.storage.from("documentos").createSignedUrl(paths[0]!, 60)).error,
          p,
        ).not.toBeNull();
      }
      for (const p of ["produtor", "armazem", "importador", "admin"])
        expect(
          ok(
            await contas[p]!.rpc("acessar_documento", { _documento_id: x.nota, _acao: "download" }),
          ),
        ).toBeTruthy();
    });
    it("não produtor não envia, exclui ou altera oficial; nem produtor burla RPC", async () => {
      for (const p of ["transportador", "armazem", "importador"]) {
        expect(
          (
            await contas[p]!.storage.from("documentos").upload(
              `${x.lote}/${p}/x.png`,
              new Uint8Array([1]),
              { contentType: "image/png" },
            )
          ).error,
        ).not.toBeNull();
        expect(
          (await contas[p]!.rpc("excluir_documento", { _documento_id: x.nota })).error,
        ).not.toBeNull();
        expect(
          (await contas[p]!.rpc("definir_area_oficial", { _documento_id: x.area })).error,
        ).not.toBeNull();
      }
      expect(
        (
          await contas["produtor"]!.rpc("registrar_documento", {
            _ator: x.produtor,
            _lote_id: x.lote,
            _path: paths[0]!,
            _tipo: "area_declarada",
          })
        ).error,
      ).not.toBeNull();
      expect(
        (
          await contas["produtor"]!.from("documentos")
            .update({ excluido_em: new Date().toISOString(), excluido_por: x.produtor })
            .eq("id", x.nota)
        ).error,
      ).not.toBeNull();
      expect(
        (await contas["produtor"]!.from("lotes").update({ qr_status: "ativo" }).eq("id", x.lote))
          .error,
      ).not.toBeNull();
    });
    it("nova versão inválida não recorre à antiga e vencimento devolve rascunho", async () => {
      const n2 = await registrar("nota_fiscal", "2020-01-01");
      const docs = ok(
        await contas["produtor"]!.rpc("listar_documentos", { _lote: x.lote, _tipo: "nota_fiscal" }),
      );
      expect(docs.length).toBe(2);
      expect(docs.find((d) => (d.documento as { id: string }).id === n2)?.vigente).toBe(true);
      expect(
        ok(await contas["produtor"]!.rpc("resumo_documentacao", { _lotes: [x.lote] }))[0]
          ?.qr_calculado,
      ).toBe("rascunho");
      semErro(await admin.from("documentos").update({ validade: null }).eq("id", n2));
      expect(
        ok(await contas["produtor"]!.rpc("resumo_documentacao", { _lotes: [x.lote] }))[0]
          ?.qr_calculado,
      ).toBe("ativo");
      semErro(await contas["produtor"]!.rpc("excluir_documento", { _documento_id: n2 }));
      expect(
        ok(await contas["produtor"]!.rpc("resumo_documentacao", { _lotes: [x.lote] }))[0]
          ?.qr_calculado,
      ).toBe("rascunho");
      await registrar("nota_fiscal");
      expect(
        ok(await contas["produtor"]!.rpc("resumo_documentacao", { _lotes: [x.lote] }))[0]
          ?.qr_calculado,
      ).toBe("ativo");
    });
    it("conciliação diária corrige QR armazenado após vencimento", async () => {
      semErro(await admin.from("documentos").update({ validade: "2020-01-01" }).eq("id", x.cert));
      semErro(await admin.from("lotes").update({ qr_status: "ativo" }).eq("id", x.lote));
      expect(
        ok(await contas["produtor"]!.rpc("resumo_documentacao", { _lotes: [x.lote] }))[0]
          ?.qr_calculado,
      ).toBe("rascunho");
      const r = await admin.rpc("conciliar_qr_validade");
      if (r.error) throw r.error;
      expect(
        ok(await contas["produtor"]!.from("lotes").select("qr_status").eq("id", x.lote).single())
          .qr_status,
      ).toBe("rascunho");
      semErro(await admin.from("documentos").update({ validade: null }).eq("id", x.cert));
    });
    it("área oficial pode usar versão anterior e talhão segue a escolhida", async () => {
      await registrar("area_declarada");
      semErro(await contas["produtor"]!.rpc("definir_area_oficial", { _documento_id: x.area }));
      expect(
        ok(
          await contas["produtor"]!.from("talhoes")
            .select("documento_origem_id,area_ha")
            .eq("id", x.talhao)
            .single(),
        ).documento_origem_id,
      ).toBe(x.area);
    });
    it("auditoria agrupa visualizações, não expõe contatos e é imutável", async () => {
      for (let i = 0; i < 2; i++)
        ok(
          await contas["transportador"]!.rpc("acessar_documento", {
            _documento_id: x.nota,
            _acao: "visualizacao",
          }),
        );
      const log = ok(await contas["transportador"]!.rpc("lote_auditoria", { _lote_id: x.lote }));
      expect(
        log.find((e) => e.acao === "visualizacao" && e.papel === "transportador")?.quantidade,
      ).toBe(3);
      expect(Object.keys(log[0]!)).not.toEqual(expect.arrayContaining(["email", "telefone", "ip"]));
      expect(JSON.stringify(log)).not.toContain("@soytrace.demo");
      expect(
        (await contas["admin"]!.from("audit_log").update({ acao: "x" }).eq("lote_id", x.lote))
          .error,
      ).not.toBeNull();
      expect((await admin.from("audit_log").delete().eq("lote_id", x.lote)).error).not.toBeNull();
    });
    it("vínculo encerrado remove documentos, log e acesso ao arquivo", async () => {
      semErro(await contas["produtor"]!.rpc("encerrar_vinculo", { _vinculo_id: x.transp }));
      expect(
        ok(await contas["transportador"]!.from("documentos").select("id").eq("lote_id", x.lote)),
      ).toEqual([]);
      expect(
        ok(await contas["transportador"]!.rpc("lote_auditoria", { _lote_id: x.lote })),
      ).toEqual([]);
      expect(
        (
          await contas["transportador"]!.rpc("acessar_documento", {
            _documento_id: x.nota,
            _acao: "visualizacao",
          })
        ).error,
      ).not.toBeNull();
    });
  },
);
