import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { classificar, explicacaoPadrao, pctDivergente } from "@/lib/conformidade";
import { decodificarPng, rasterParaPoligono } from "@/lib/conformidade-raster";
import { analiseDemonstracao, periodos } from "@/lib/conformidade.server";

const base = {
  areaDeclaradaHa: 200,
  areaCultivadaHa: 190,
  perdaDentroHa: 0,
  perdaEntornoHa: 0,
  prodesSobrepoe: false,
  imagensInsuficientes: false,
};

describe("status de conformidade", () => {
  it("conforme: perda abaixo de 1 ha e 1%, sem PRODES e divergência até 10%", () => {
    expect(classificar(base)).toMatchObject({ resultado: "conforme", motivos: [] });
    expect(classificar({ ...base, areaCultivadaHa: 180, perdaDentroHa: 0.9 }).resultado).toBe("conforme");
  });
  it("atenção: divergência entre 10% e 25%", () => {
    expect(classificar({ ...base, areaCultivadaHa: 170 })).toMatchObject({
      resultado: "atencao",
      motivos: ["DIVERGENCIA_MEDIA"],
    });
    expect(classificar({ ...base, areaCultivadaHa: 150 }).resultado).toBe("atencao");
  });
  it("atenção: perda só no entorno ou imagens insuficientes", () => {
    expect(classificar({ ...base, perdaEntornoHa: 2 }).motivos).toEqual(["PERDA_ENTORNO"]);
    expect(
      classificar({ ...base, areaCultivadaHa: 20, perdaDentroHa: 5, imagensInsuficientes: true }),
    ).toMatchObject({ resultado: "atencao", motivos: ["IMAGENS_INSUFICIENTES"] });
  });
  it("não conforme: perda dentro acima de 1 ha ou 1%", () => {
    expect(classificar({ ...base, perdaDentroHa: 1.5 }).resultado).toBe("nao_conforme");
    expect(
      classificar({ ...base, areaDeclaradaHa: 20, areaCultivadaHa: 19.5, perdaDentroHa: 0.3 }).motivos,
    ).toEqual(["PERDA_DENTRO"]);
  });
  it("não conforme: PRODES pós-2020 ou divergência acima de 25%", () => {
    expect(classificar({ ...base, prodesSobrepoe: true }).motivos).toEqual(["PRODES"]);
    expect(classificar({ ...base, areaCultivadaHa: 149 })).toMatchObject({
      resultado: "nao_conforme",
      motivos: ["DIVERGENCIA_ALTA"],
    });
  });
  it("falha do PRODES é informada sem mudar o status", () => {
    expect(classificar({ ...base, prodesSobrepoe: null, prodesFalhou: true })).toMatchObject({
      resultado: "conforme",
      motivos: ["PRODES_INDISPONIVEL"],
    });
  });
  it("% divergente", () => {
    expect(pctDivergente(200, 170)).toBeCloseTo(15);
    expect(pctDivergente(200, 230)).toBeCloseTo(15);
    expect(pctDivergente(0, 10)).toBe(100);
  });
});

describe("demonstração", () => {
  const poligono = {
    type: "Polygon" as const,
    coordinates: [
      [
        [-55, -12],
        [-54.99, -12],
        [-54.99, -12.01],
        [-55, -12.01],
        [-55, -12],
      ],
    ],
  };
  it("é marcada como demonstração, repetível e sem PRODES", () => {
    const a = analiseDemonstracao(poligono, 120, "doc-1");
    expect(a).toEqual(analiseDemonstracao(poligono, 120, "doc-1"));
    expect(a.modo).toBe("demonstracao");
    expect(a.prodes.consultado).toBe(false);
    expect(a.areaCultivadaHa).toBeGreaterThan(120 * 0.8);
    expect(a.areaCultivadaHa).toBeLessThanOrEqual(120);
  });
  it("a explicação padrão avisa que os valores são simulados", () => {
    const c = classificar(base);
    const texto = explicacaoPadrao(
      { ...base, ...c, modo: "demonstracao", periodoAntes: "a", periodoDepois: "b" },
      "pt",
    );
    expect(texto).toContain("demonstração");
    expect(texto).toContain("Conforme");
  });
  it("usa a última estação seca completa", () => {
    expect(periodos(new Date("2026-12-18T00:00:00Z")).seca.from).toBe("2026-06-01T00:00:00Z");
    expect(periodos(new Date("2026-07-01T00:00:00Z")).seca.from).toBe("2025-06-01T00:00:00Z");
    expect(periodos(new Date("2026-12-18T00:00:00Z")).antes.to).toBe("2020-09-30T00:00:00Z");
  });
});

describe("leitura da imagem classificada", () => {
  function png(largura: number, altura: number, px: number[]) {
    const crc = (b: Uint8Array) => {
      let c = ~0;
      for (const v of b) {
        c ^= v;
        for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
      }
      return ~c >>> 0;
    };
    const bloco = (tipo: string, dados: Uint8Array) => {
      const b = new Uint8Array(12 + dados.length);
      const dv = new DataView(b.buffer);
      dv.setUint32(0, dados.length);
      for (let i = 0; i < 4; i++) b[4 + i] = tipo.charCodeAt(i);
      b.set(dados, 8);
      dv.setUint32(8 + dados.length, crc(b.subarray(4, 8 + dados.length)));
      return b;
    };
    const ihdr = new Uint8Array(13);
    const dv = new DataView(ihdr.buffer);
    dv.setUint32(0, largura);
    dv.setUint32(4, altura);
    ihdr[8] = 8;
    const bruto = new Uint8Array((largura + 1) * altura);
    for (let y = 0; y < altura; y++) {
      // filtro Sub na segunda linha exercita a reconstrução
      bruto[y * (largura + 1)] = y === 1 ? 1 : 0;
      for (let x = 0; x < largura; x++) {
        const v = px[y * largura + x] ?? 0;
        const ant = y === 1 && x > 0 ? (px[y * largura + x - 1] ?? 0) : 0;
        bruto[y * (largura + 1) + 1 + x] = (v - ant) & 255;
      }
    }
    const partes = [
      Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]),
      bloco("IHDR", ihdr),
      bloco("IDAT", new Uint8Array(deflateSync(bruto))),
      bloco("IEND", new Uint8Array(0)),
    ];
    const out = new Uint8Array(partes.reduce((s, p) => s + p.length, 0));
    let o = 0;
    for (const p of partes) {
      out.set(p, o);
      o += p.length;
    }
    return out;
  }
  it("decodifica PNG em tons de cinza", () => {
    const px = [0, 1, 2, 3, 4, 2, 2, 0];
    const r = decodificarPng(png(4, 2, px));
    expect(r.largura).toBe(4);
    expect([...r.pixels]).toEqual(px);
    expect(() => decodificarPng(new Uint8Array(20))).toThrow("PNG_INVALIDO");
  });
  it("transforma pixels marcados em retângulos georreferenciados", () => {
    const g = rasterParaPoligono(Uint8Array.from([1, 1, 0, 0, 1, 1, 0, 1]), 4, 2, [0, 0, 4, 2]);
    expect(g?.coordinates).toHaveLength(2);
    expect(g?.coordinates[0]?.[0]).toEqual([
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
      [0, 0],
    ]);
    expect(rasterParaPoligono(new Uint8Array(8), 4, 2, [0, 0, 4, 2])).toBeNull();
  });
});
