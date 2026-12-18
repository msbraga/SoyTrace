import { area } from "@turf/area";
import { booleanValid } from "@turf/boolean-valid";
import { booleanWithin } from "@turf/boolean-within";
import { kinks } from "@turf/kinks";
import type { Polygon, MultiPolygon } from "geojson";
import brasil from "./brasil-contorno.json";
import { extensao, MAX_ARQUIVO } from "./documentos";

/** Natural Earth (domínio público), via datasets/geo-countries; simplificação 0,01 grau. Não é certificação CAR. */
export function validarGeometria(bruto: unknown): {
  poligono: Polygon | MultiPolygon;
  areaHa: number;
} {
  const polys: Polygon[] = [];
  let pontos = 0;
  function coletar(v: unknown, prof = 0) {
    if (prof > 8 || !v || typeof v !== "object") throw new Error("GEOMETRIA_INVALIDA");
    const g = v as Record<string, unknown>;
    if (g["crs"] && !JSON.stringify(g["crs"]).match(/4326|CRS84/))
      throw new Error("PROJECAO_INVALIDA");
    if (g["type"] === "FeatureCollection" && Array.isArray(g["features"])) {
      if (g["features"].length > 100) throw new Error("GEOMETRIA_COMPLEXA");
      for (const f of g["features"]) coletar(f, prof + 1);
      return;
    }
    if (g["type"] === "Feature") {
      coletar(g["geometry"], prof + 1);
      return;
    }
    if (g["type"] === "MultiPolygon" && Array.isArray(g["coordinates"])) {
      for (const c of g["coordinates"]) coletar({ type: "Polygon", coordinates: c }, prof + 1);
      return;
    }
    if (g["type"] !== "Polygon" || !Array.isArray(g["coordinates"]) || !g["coordinates"].length)
      throw new Error("SEM_POLIGONO");
    const coords: number[][][] = [];
    for (const ring of g["coordinates"]) {
      if (!Array.isArray(ring) || ring.length < 4) throw new Error("GEOMETRIA_INVALIDA");
      const arr: number[][] = [];
      for (const p of ring) {
        if (
          !Array.isArray(p) ||
          typeof p[0] !== "number" ||
          typeof p[1] !== "number" ||
          !Number.isFinite(p[0]) ||
          !Number.isFinite(p[1]) ||
          Math.abs(p[0]) > 180 ||
          Math.abs(p[1]) > 90
        )
          throw new Error("GEOMETRIA_INVALIDA");
        if (++pontos > 10000) throw new Error("GEOMETRIA_COMPLEXA");
        arr.push([p[0], p[1]]);
      }
      const a = arr[0],
        b = arr[arr.length - 1];
      if (!a || !b || a[0] !== b[0] || a[1] !== b[1]) throw new Error("GEOMETRIA_INVALIDA");
      coords.push(arr);
    }
    const p: Polygon = { type: "Polygon", coordinates: coords };
    if (!booleanValid(p) || kinks(p).features.length > 0 || area(p) <= 0)
      throw new Error("GEOMETRIA_INVALIDA");
    const shell: Polygon = { type: "Polygon", coordinates: [coords[0]!] };
    const holes = coords.slice(1).map((r) => ({ type: "Polygon" as const, coordinates: [r] }));
    for (let i = 0; i < holes.length; i++) {
      if (!booleanWithin(holes[i]!, shell)) throw new Error("GEOMETRIA_INVALIDA");
      for (let j = 0; j < i; j++) {
        if (booleanWithin(holes[i]!, holes[j]!) || booleanWithin(holes[j]!, holes[i]!))
          throw new Error("GEOMETRIA_INVALIDA");
      }
    }
    if (!booleanWithin(p, brasil as MultiPolygon)) throw new Error("FORA_DO_BRASIL");
    polys.push(p);
  }
  coletar(bruto);
  if (!polys.length) throw new Error("SEM_POLIGONO");
  const poligono: Polygon | MultiPolygon =
    polys.length === 1
      ? polys[0]!
      : { type: "MultiPolygon", coordinates: polys.map((p) => p.coordinates) };
  if (!booleanValid(poligono)) throw new Error("GEOMETRIA_INVALIDA");
  return { poligono, areaHa: area(poligono) / 10000 };
}
export async function lerGeoespacial(bytes: ArrayBuffer, nome: string) {
  if (bytes.byteLength > MAX_ARQUIVO) throw new Error("TAMANHO_ARQUIVO_INVALIDO");
  const ext = extensao(nome);
  let geo: unknown;
  try {
    if (ext === "json" || ext === "geojson") geo = JSON.parse(new TextDecoder().decode(bytes));
    else if (ext === "kml") {
      const texto = new TextDecoder().decode(bytes);
      if (/<!DOCTYPE|<!ENTITY/i.test(texto)) throw new Error("ARQUIVO_INVALIDO");
      const [{ DOMParser }, { kml }] = await Promise.all([
        import("@xmldom/xmldom"),
        import("@tmcw/togeojson"),
      ]);
      geo = kml(new DOMParser().parseFromString(texto, "text/xml"));
    } else if (ext === "zip") {
      const { Unzip, UnzipInflate } = await import("fflate");
      let total = 0,
        arquivos = 0;
      const zip: Record<string, Uint8Array> = {};
      const unzip = new Unzip((f) => {
        if (++arquivos > 30 || (f.originalSize ?? 0) > MAX_ARQUIVO)
          throw new Error("ZIP_MUITO_GRANDE");
        if (!/\.(shp|prj)$/i.test(f.name)) return;
        if (zip[f.name]) throw new Error("ARQUIVO_INVALIDO");
        const chunks: Uint8Array[] = [];
        let tamanho = 0;
        f.ondata = (erro, chunk, final) => {
          if (erro) throw new Error("ARQUIVO_ILEGIVEL");
          total += chunk.length;
          tamanho += chunk.length;
          if (total > 40 * 1024 * 1024 || tamanho > MAX_ARQUIVO)
            throw new Error("ZIP_MUITO_GRANDE");
          chunks.push(chunk);
          if (final) {
            const b = new Uint8Array(tamanho);
            let pos = 0;
            for (const c of chunks) {
              b.set(c, pos);
              pos += c.length;
            }
            zip[f.name] = b;
          }
        };
        f.start();
      });
      unzip.register(UnzipInflate);
      const compressed = new Uint8Array(bytes);
      for (let i = 0; i < compressed.length; i += 4096)
        unzip.push(compressed.subarray(i, i + 4096), i + 4096 >= compressed.length);
      const nomes = Object.keys(zip).filter((n) => /\.shp$/i.test(n));
      if (nomes.length !== 1) throw new Error("ZIP_SEM_SHP");
      const shpNome = nomes[0]!;
      const shp = zip[shpNome]!;
      const prjNome = Object.keys(zip).find(
        (n) => n.toLowerCase() === shpNome.replace(/\.shp$/i, ".prj").toLowerCase(),
      );
      const prj = prjNome ? new TextDecoder().decode(zip[prjNome]) : undefined;
      const { lerShapefile } = await import("./shapefile");
      geo = lerShapefile(shp, prj);
    } else throw new Error("FORMATO_INVALIDO");
  } catch (e) {
    if (e instanceof Error && /^(ZIP_|ARQUIVO_|FORMATO_)/.test(e.message)) throw e;
    throw new Error("ARQUIVO_ILEGIVEL");
  }
  return validarGeometria(geo);
}
export function validarAssinatura(bytes: ArrayBuffer, nome: string) {
  const b = new Uint8Array(bytes),
    ext = extensao(nome);
  const ok =
    ext === "pdf"
      ? new TextDecoder().decode(b.slice(0, 5)) === "%PDF-"
      : ext === "png"
        ? [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => b[i] === v)
        : ["jpg", "jpeg"].includes(ext)
          ? b[0] === 255 && b[1] === 216 && b[2] === 255
          : false;
  if (!ok) throw new Error("ARQUIVO_ILEGIVEL");
}
