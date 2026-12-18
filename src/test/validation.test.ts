import { describe, expect, it } from "vitest";

import { cnpjValido, cpfValido, documentoValido, lerPoligono, lerVolume, safraValida } from "@/lib/validation";

describe("documentos do cadastro", () => {
  it("aceita CPF com dígitos verificadores corretos e rejeita os incorretos", () => {
    expect(cpfValido("529.982.247-25")).toBe(true);
    expect(cpfValido("529.982.247-26")).toBe(false);
    expect(cpfValido("111.111.111-11")).toBe(false);
  });

  it("aceita CNPJ com dígitos verificadores corretos e rejeita os incorretos", () => {
    expect(cnpjValido("11.222.333/0001-81")).toBe(true);
    expect(cnpjValido("11.222.333/0001-80")).toBe(false);
  });

  it("aceita tax ID estrangeiro para importador", () => {
    expect(documentoValido("tax_id", "NL859123456B01")).toBe(true);
    expect(documentoValido("tax_id", "12")).toBe(false);
  });
});

describe("safra", () => {
  it("aceita ano agrícola consecutivo", () => {
    expect(safraValida("2025/26")).toBe(true);
    expect(safraValida("2026")).toBe(true);
    expect(safraValida("2025/27")).toBe(false);
    expect(safraValida("25/26")).toBe(false);
  });
});

describe("polígono do talhão", () => {
  const anel = [
    [-55.742, -12.531],
    [-55.718, -12.531],
    [-55.716, -12.548],
    [-55.742, -12.531],
  ];

  it("lê Polygon e Feature e calcula área positiva", () => {
    const direto = lerPoligono(JSON.stringify({ type: "Polygon", coordinates: [anel] }));
    const feature = lerPoligono(
      JSON.stringify({ type: "Feature", geometry: { type: "Polygon", coordinates: [anel] } }),
    );
    expect(direto.ok).toBe(true);
    expect(feature.ok).toBe(true);
    if (direto.ok) expect(direto.areaHa).toBeGreaterThan(100);
  });

  it("rejeita anel aberto, coordenada fora da faixa e outros tipos", () => {
    const aberto = [...anel.slice(0, 3), [-55.7, -12.5]];
    expect(lerPoligono(JSON.stringify({ type: "Polygon", coordinates: [aberto] })).ok).toBe(false);
    expect(
      lerPoligono(JSON.stringify({ type: "Polygon", coordinates: [[[200, 0], [1, 1], [2, 2], [200, 0]]] })).ok,
    ).toBe(false);
    expect(lerPoligono(JSON.stringify({ type: "Point", coordinates: [0, 0] })).ok).toBe(false);
    expect(lerPoligono("não é json").ok).toBe(false);
  });
});

describe("volume do lote", () => {
  it("lê toneladas nos formatos brasileiro e inglês", () => {
    expect(lerVolume("1250", "pt")).toBe(1250);
    expect(lerVolume("1.250,5", "pt")).toBe(1250.5);
    expect(lerVolume("780,5", "pt")).toBe(780.5);
    expect(lerVolume("1,250.5", "en")).toBe(1250.5);
  });

  it("rejeita zero, negativos e texto", () => {
    expect(lerVolume("0", "pt")).toBeNull();
    expect(lerVolume("-5", "pt")).toBeNull();
    expect(lerVolume("mil", "pt")).toBeNull();
  });
});
