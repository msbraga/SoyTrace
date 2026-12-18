import { unzlibSync } from "fflate";
import type { MultiPolygon } from "geojson";

/** Lê um PNG de 8 bits não entrelaçado e devolve o primeiro canal de cada pixel. */
export function decodificarPng(bytes: Uint8Array) {
  const assinatura = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!assinatura.every((v, i) => bytes[i] === v)) throw new Error("PNG_INVALIDO");
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 8,
    largura = 0,
    altura = 0,
    canais = 1;
  const idat: Uint8Array[] = [];
  while (pos + 8 <= bytes.length) {
    const tam = dv.getUint32(pos);
    const tipo = String.fromCharCode(...bytes.subarray(pos + 4, pos + 8));
    const dados = bytes.subarray(pos + 8, pos + 8 + tam);
    if (tipo === "IHDR") {
      largura = dv.getUint32(pos + 8);
      altura = dv.getUint32(pos + 12);
      const cor = dados[9];
      if (dados[8] !== 8 || dados[12] !== 0) throw new Error("PNG_INVALIDO");
      canais = cor === 0 ? 1 : cor === 2 ? 3 : cor === 4 ? 2 : cor === 6 ? 4 : 0;
      if (!canais) throw new Error("PNG_INVALIDO");
    } else if (tipo === "IDAT") idat.push(dados);
    else if (tipo === "IEND") break;
    pos += 12 + tam;
  }
  if (!largura || !altura || largura * altura > 4_000_000) throw new Error("PNG_INVALIDO");
  let total = 0;
  for (const c of idat) total += c.length;
  const junto = new Uint8Array(total);
  let o = 0;
  for (const c of idat) {
    junto.set(c, o);
    o += c.length;
  }
  const bruto = unzlibSync(junto);
  const passo = largura * canais;
  if (bruto.length < (passo + 1) * altura) throw new Error("PNG_INVALIDO");
  const linha = new Uint8Array(passo);
  const anterior = new Uint8Array(passo);
  const pixels = new Uint8Array(largura * altura);
  for (let y = 0; y < altura; y++) {
    const ini = y * (passo + 1);
    const filtro = bruto[ini];
    for (let i = 0; i < passo; i++) {
      const x = bruto[ini + 1 + i] ?? 0;
      const a = i >= canais ? (linha[i - canais] ?? 0) : 0;
      const b = anterior[i] ?? 0;
      const c = i >= canais ? (anterior[i - canais] ?? 0) : 0;
      let v = x;
      if (filtro === 1) v = x + a;
      else if (filtro === 2) v = x + b;
      else if (filtro === 3) v = x + ((a + b) >> 1);
      else if (filtro === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a),
          pb = Math.abs(p - b),
          pc = Math.abs(p - c);
        v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      }
      linha[i] = v & 255;
    }
    for (let x = 0; x < largura; x++) pixels[y * largura + x] = linha[x * canais] ?? 0;
    anterior.set(linha);
  }
  return { largura, altura, pixels };
}

/** Converte os pixels marcados em retângulos GeoJSON; linha 0 é o norte. */
export function rasterParaPoligono(
  marcado: Uint8Array,
  largura: number,
  altura: number,
  bbox: [number, number, number, number],
  maximo = 2500,
): MultiPolygon | null {
  let grade = marcado,
    w = largura,
    h = altura;
  for (;;) {
    const ret: number[][] = [];
    let abertos = new Map<string, number[]>();
    for (let y = 0; y < h; y++) {
      const novos = new Map<string, number[]>();
      let x = 0;
      while (x < w) {
        if (!grade[y * w + x]) {
          x++;
          continue;
        }
        const x0 = x;
        while (x < w && grade[y * w + x]) x++;
        const chave = `${x0}-${x}`;
        const antigo = abertos.get(chave);
        if (antigo) {
          antigo[3] = y + 1;
          novos.set(chave, antigo);
        } else {
          const r = [x0, y, x, y + 1];
          ret.push(r);
          novos.set(chave, r);
        }
      }
      abertos = novos;
    }
    if (ret.length <= maximo || w <= 8 || h <= 8) {
      if (!ret.length) return null;
      const dx = (bbox[2] - bbox[0]) / w,
        dy = (bbox[3] - bbox[1]) / h;
      const f = (v: number) => Math.round(v * 1e6) / 1e6;
      return {
        type: "MultiPolygon",
        coordinates: ret.slice(0, maximo).map(([x0 = 0, y0 = 0, x1 = 0, y1 = 0]) => {
          const oeste = f(bbox[0] + x0 * dx),
            leste = f(bbox[0] + x1 * dx),
            norte = f(bbox[3] - y0 * dy),
            sul = f(bbox[3] - y1 * dy);
          return [
            [
              [oeste, sul],
              [leste, sul],
              [leste, norte],
              [oeste, norte],
              [oeste, sul],
            ],
          ];
        }),
      };
    }
    const w2 = Math.ceil(w / 2),
      h2 = Math.ceil(h / 2);
    const menor = new Uint8Array(w2 * h2);
    for (let y = 0; y < h2; y++)
      for (let x = 0; x < w2; x++) {
        let s = 0;
        for (let j = 0; j < 2; j++)
          for (let i = 0; i < 2; i++) {
            const xx = x * 2 + i,
              yy = y * 2 + j;
            if (xx < w && yy < h && grade[yy * w + xx]) s++;
          }
        menor[y * w2 + x] = s >= 2 ? 1 : 0;
      }
    grade = menor;
    w = w2;
    h = h2;
  }
}
