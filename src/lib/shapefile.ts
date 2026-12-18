import proj4 from "proj4";
import { booleanWithin } from "@turf/boolean-within";
import { area } from "@turf/area";
import type { Polygon } from "geojson";

/** Leitor limitado aos tipos Polygon, PolygonZ e PolygonM. Atributos DBF não são necessários para extrair área. */
export function lerShapefile(bytes: Uint8Array, prj?: string) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    v.byteLength < 100 ||
    v.getInt32(0, false) !== 9994 ||
    v.getInt32(28, true) !== 1000 ||
    v.getInt32(24, false) * 2 !== v.byteLength
  )
    throw new Error("ARQUIVO_ILEGIVEL");
  const transform = prj ? proj4(prj, "EPSG:4326") : null;
  const polygons: Polygon[] = [];
  let pos = 100,
    total = 0,
    records = 0;
  while (pos < v.byteLength) {
    if (pos + 8 > v.byteLength || ++records > 100) throw new Error("GEOMETRIA_COMPLEXA");
    const len = v.getInt32(pos + 4, false) * 2;
    pos += 8;
    if (len < 4 || pos + len > v.byteLength) throw new Error("ARQUIVO_ILEGIVEL");
    const tipo = v.getInt32(pos, true);
    if (tipo === 0) {
      pos += len;
      continue;
    }
    if (![5, 15, 25].includes(tipo) || len < 44) throw new Error("SEM_POLIGONO");
    const parts = v.getInt32(pos + 36, true),
      num = v.getInt32(pos + 40, true);
    total += num;
    if (parts <= 0 || parts > 100 || num < 4 || total > 10000 || 44 + parts * 4 + num * 16 > len)
      throw new Error("GEOMETRIA_COMPLEXA");
    const rings: number[][][] = [];
    for (let i = 0; i < parts; i++) {
      const start = v.getInt32(pos + 44 + i * 4, true),
        end = i + 1 < parts ? v.getInt32(pos + 44 + (i + 1) * 4, true) : num;
      if (start < 0 || end > num || end - start < 4) throw new Error("GEOMETRIA_INVALIDA");
      const ring: number[][] = [];
      for (let j = start; j < end; j++) {
        const off = pos + 44 + parts * 4 + j * 16;
        const p: [number, number] = [v.getFloat64(off, true), v.getFloat64(off + 8, true)];
        ring.push(transform ? transform.forward(p) : p);
      }
      rings.push(ring);
    }
    const shells = rings.map((r) => ({ type: "Polygon" as const, coordinates: [r] }));
    const sizes = shells.map((p) => area(p));
    const parents = shells.map((p, i) => {
      let parent = -1;
      for (let j = 0; j < shells.length; j++) {
        if (
          i !== j &&
          sizes[j]! > sizes[i]! &&
          booleanWithin(p, shells[j]!) &&
          (parent < 0 || sizes[j]! < sizes[parent]!)
        )
          parent = j;
      }
      return parent;
    });
    const depths = parents.map((_, i) => {
      let d = 0,
        p = parents[i]!;
      while (p >= 0) {
        if (++d > 100) throw new Error("GEOMETRIA_INVALIDA");
        p = parents[p]!;
      }
      return d;
    });
    rings.forEach((r, i) => {
      if (depths[i]! % 2 === 0)
        polygons.push({
          type: "Polygon",
          coordinates: [r, ...rings.filter((_, j) => parents[j] === i)],
        });
    });
    pos += len;
  }
  return {
    type: "FeatureCollection",
    features: polygons.map((geometry) => ({ type: "Feature", geometry, properties: {} })),
  };
}
