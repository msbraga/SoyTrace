import { describe, it, expect } from "vitest";
import { statusDocumento, validarArquivo, MAX_ARQUIVO, hojeBrasil } from "@/lib/documentos";
import { validarGeometria, lerGeoespacial, validarAssinatura } from "@/lib/geoespacial";
import { zipSync } from "fflate";
const poligono = {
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
};
function bytes(s: string) {
  return new TextEncoder().encode(s).buffer;
}
describe("documentos: regras aprovadas", () => {
  it("limite de 20 MB também para ZIP", () => {
    expect(() => validarArquivo("area.zip", MAX_ARQUIVO, "area_declarada")).not.toThrow();
    expect(() => validarArquivo("area.zip", MAX_ARQUIVO + 1, "area_declarada")).toThrow("TAMANHO");
    expect(() => validarArquivo("a.pdf", 0, "nota_fiscal")).toThrow("TAMANHO");
  });
  it("apenas geoespacial para área declarada e PDF/JPG/PNG nos demais", () => {
    expect(() => validarArquivo("a.pdf", 20, "area_declarada")).toThrow("FORMATO");
    expect(() => validarArquivo("a.zip", 20, "nota_fiscal")).toThrow("FORMATO");
    expect(() => validarArquivo("a.png", 20, "nota_fiscal")).not.toThrow();
  });
  it("alerta inclusivo em 30 dias e validade até o fim do dia", () => {
    const d = { excluido_em: null, vigente: true, validade: "2026-12-31" };
    expect(statusDocumento(d, "2026-12-01")).toBe("a_vencer");
    expect(statusDocumento(d, "2026-11-30")).toBe("vigente");
    expect(statusDocumento(d, "2026-12-31")).toBe("a_vencer");
    expect(statusDocumento(d, "2027-01-01")).toBe("vencido");
  });
  it("histórico e exclusão não são versões vigentes", () => {
    expect(statusDocumento({ excluido_em: null, vigente: false, validade: null })).toBe(
      "historico",
    );
    expect(statusDocumento({ excluido_em: "2026-12-01", vigente: true, validade: null })).toBe(
      "excluido",
    );
  });
  it("dia de validade segue Brasília", () => {
    expect(hojeBrasil(new Date("2026-12-19T01:00:00Z"))).toBe("2026-12-18");
  });
  it("calcula área no Brasil e subtrai buracos", () => {
    const cheio = validarGeometria(poligono);
    expect(cheio.areaHa).toBeGreaterThan(100);
    expect(cheio.areaHa).toBeLessThan(130);
    const f = validarGeometria({
      ...poligono,
      coordinates: [
        ...poligono.coordinates,
        [
          [-54.998, -12.002],
          [-54.998, -12.004],
          [-54.996, -12.004],
          [-54.996, -12.002],
          [-54.998, -12.002],
        ],
      ],
    });
    expect(f.areaHa).toBeLessThan(cheio.areaHa);
  });
  it("rejeita fora do Brasil, anel aberto e autointerseção", () => {
    expect(() =>
      validarGeometria({
        type: "Polygon",
        coordinates: [
          [
            [0, 40],
            [1, 40],
            [1, 41],
            [0, 41],
            [0, 40],
          ],
        ],
      }),
    ).toThrow("FORA_DO_BRASIL");
    expect(() =>
      validarGeometria({ ...poligono, coordinates: [poligono.coordinates[0]!.slice(0, -1)] }),
    ).toThrow("GEOMETRIA_INVALIDA");
    expect(() =>
      validarGeometria({
        type: "Polygon",
        coordinates: [
          [
            [-55, -12],
            [-54.99, -12.01],
            [-55, -12.01],
            [-54.99, -12],
            [-55, -12],
          ],
        ],
      }),
    ).toThrow("GEOMETRIA_INVALIDA");
  });
  it("GeoJSON e KML preservam polígonos", async () => {
    expect(
      (await lerGeoespacial(bytes(JSON.stringify(poligono)), "a.geojson")).areaHa,
    ).toBeGreaterThan(100);
    const kml =
      '<kml xmlns="http://www.opengis.net/kml/2.2"><Placemark><Polygon><outerBoundaryIs><LinearRing><coordinates>-55,-12 -54.99,-12 -54.99,-12.01 -55,-12.01 -55,-12</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></kml>';
    expect((await lerGeoespacial(bytes(kml), "a.kml")).areaHa).toBeGreaterThan(100);
  });
  it("não ignora uma segunda área fora do Brasil", () => {
    expect(() =>
      validarGeometria({
        type: "FeatureCollection",
        features: [
          { type: "Feature", geometry: poligono },
          {
            type: "Feature",
            geometry: {
              type: "Polygon",
              coordinates: [
                [
                  [0, 40],
                  [1, 40],
                  [1, 41],
                  [0, 41],
                  [0, 40],
                ],
              ],
            },
          },
        ],
      }),
    ).toThrow("FORA_DO_BRASIL");
  });
  it("rejeita buraco externo e buracos aninhados", () => {
    expect(() =>
      validarGeometria({
        ...poligono,
        coordinates: [
          ...poligono.coordinates,
          [
            [-54.98, -12],
            [-54.975, -12],
            [-54.975, -12.005],
            [-54.98, -12.005],
            [-54.98, -12],
          ],
        ],
      }),
    ).toThrow("GEOMETRIA_INVALIDA");
    expect(() =>
      validarGeometria({
        ...poligono,
        coordinates: [
          ...poligono.coordinates,
          [
            [-54.999, -12.001],
            [-54.995, -12.001],
            [-54.995, -12.006],
            [-54.999, -12.006],
            [-54.999, -12.001],
          ],
          [
            [-54.998, -12.002],
            [-54.997, -12.002],
            [-54.997, -12.003],
            [-54.998, -12.003],
            [-54.998, -12.002],
          ],
        ],
      }),
    ).toThrow("GEOMETRIA_INVALIDA");
  });
  it("lê shapefile ZIP com um polígono WGS84", async () => {
    const points = poligono.coordinates[0]!;
    const content = 48 + points.length * 16;
    const b = new Uint8Array(108 + content);
    const v = new DataView(b.buffer);
    v.setInt32(0, 9994, false);
    v.setInt32(24, b.length / 2, false);
    v.setInt32(28, 1000, true);
    v.setInt32(32, 5, true);
    v.setInt32(100, 1, false);
    v.setInt32(104, content / 2, false);
    v.setInt32(108, 5, true);
    v.setInt32(144, 1, true);
    v.setInt32(148, points.length, true);
    v.setInt32(152, 0, true);
    points.forEach((p, i) => {
      v.setFloat64(156 + i * 16, p[0]!, true);
      v.setFloat64(164 + i * 16, p[1]!, true);
    });
    const r = await lerGeoespacial(zipSync({ "area.shp": b }).buffer as ArrayBuffer, "area.zip");
    expect(r.areaHa).toBeGreaterThan(100);
    expect(r.poligono.type).toBe("Polygon");
  });
  it("ZIP sem shapefile e arquivos falsos mostram erro", async () => {
    await expect(
      lerGeoespacial(zipSync({ "x.txt": new Uint8Array([1]) }).buffer as ArrayBuffer, "a.zip"),
    ).rejects.toThrow("ZIP_SEM_SHP");
    expect(() => validarAssinatura(bytes("nao e pdf"), "a.pdf")).toThrow("ARQUIVO_ILEGIVEL");
  });
});
