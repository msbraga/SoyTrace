export type TipoDocumento = "cpf" | "cnpj" | "tax_id";

export function soDigitos(valor: string): string {
  return valor.replace(/\D/g, "");
}

export function cpfValido(valor: string): boolean {
  const d = soDigitos(valor);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const digito = (tamanho: number): number => {
    let soma = 0;
    for (let i = 0; i < tamanho; i++) soma += Number(d.charAt(i)) * (tamanho + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(9) === Number(d.charAt(9)) && digito(10) === Number(d.charAt(10));
}

export function cnpjValido(valor: string): boolean {
  const d = soDigitos(valor);
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const digito = (tamanho: number): number => {
    let soma = 0;
    let peso = tamanho - 7;
    for (let i = 0; i < tamanho; i++) {
      soma += Number(d.charAt(i)) * peso;
      peso = peso === 2 ? 9 : peso - 1;
    }
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  return digito(12) === Number(d.charAt(12)) && digito(13) === Number(d.charAt(13));
}

/** Tax ID estrangeiro: 5 a 30 caracteres alfanuméricos (pontuação é ignorada). */
export function taxIdValido(valor: string): boolean {
  const limpo = valor.replace(/[^0-9A-Za-z]/g, "");
  return limpo.length >= 5 && limpo.length <= 30;
}

export function documentoValido(tipo: TipoDocumento, valor: string): boolean {
  if (tipo === "cpf") return cpfValido(valor);
  if (tipo === "cnpj") return cnpjValido(valor);
  return taxIdValido(valor);
}

/** Safra no formato 2025/26 (ano agrícola) ou 2026. */
export function safraValida(valor: string): boolean {
  const v = valor.trim();
  const m = /^(\d{4})(?:\/(\d{2}))?$/.exec(v);
  if (!m) return false;
  const ano = Number(m[1]);
  if (ano < 2000 || ano > 2100) return false;
  if (m[2] === undefined) return true;
  return Number(m[2]) === (ano + 1) % 100;
}

export type Anel = [number, number][];
export type PoligonoGeoJSON = { type: "Polygon"; coordinates: Anel[] };
export type ResultadoPoligono =
  | { ok: true; poligono: PoligonoGeoJSON; areaHa: number }
  | { ok: false; erro: "json" | "tipo" | "coordenadas" };

function ehPar(valor: unknown): valor is [number, number] {
  if (!Array.isArray(valor) || valor.length < 2) return false;
  const lng: unknown = valor[0];
  const lat: unknown = valor[1];
  return (
    typeof lng === "number" &&
    typeof lat === "number" &&
    Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    lng >= -180 &&
    lng <= 180 &&
    lat >= -90 &&
    lat <= 90
  );
}

function areaAnelHa(anel: Anel): number {
  // Área aproximada por projeção equiretangular em torno da latitude média.
  const R = 6371008.8;
  const latMedia = anel.reduce((s, p) => s + p[1], 0) / anel.length;
  const cos = Math.cos((latMedia * Math.PI) / 180);
  let soma = 0;
  for (let i = 0; i < anel.length - 1; i++) {
    const a = anel[i];
    const b = anel[i + 1];
    if (!a || !b) continue;
    const ax = ((a[0] * Math.PI) / 180) * R * cos;
    const ay = ((a[1] * Math.PI) / 180) * R;
    const bx = ((b[0] * Math.PI) / 180) * R * cos;
    const by = ((b[1] * Math.PI) / 180) * R;
    soma += ax * by - bx * ay;
  }
  return Math.abs(soma) / 2 / 10000;
}

/** Aceita Polygon, Feature ou FeatureCollection (primeiro polígono) em GeoJSON. */
export function lerPoligono(texto: string): ResultadoPoligono {
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch {
    return { ok: false, erro: "json" };
  }
  let geo: unknown = bruto;
  for (let i = 0; i < 3; i++) {
    if (typeof geo !== "object" || geo === null) return { ok: false, erro: "tipo" };
    const obj = geo as Record<string, unknown>;
    if (obj["type"] === "FeatureCollection" && Array.isArray(obj["features"])) {
      geo = obj["features"][0];
    } else if (obj["type"] === "Feature") {
      geo = obj["geometry"];
    } else {
      break;
    }
  }
  if (typeof geo !== "object" || geo === null) return { ok: false, erro: "tipo" };
  const g = geo as Record<string, unknown>;
  if (g["type"] !== "Polygon" || !Array.isArray(g["coordinates"])) return { ok: false, erro: "tipo" };
  const aneis: Anel[] = [];
  for (const anel of g["coordinates"] as unknown[]) {
    if (!Array.isArray(anel) || anel.length < 4 || anel.length > 5000) {
      return { ok: false, erro: "coordenadas" };
    }
    const pontos: Anel = [];
    for (const p of anel as unknown[]) {
      if (!ehPar(p)) return { ok: false, erro: "coordenadas" };
      pontos.push([p[0], p[1]]);
    }
    const primeiro = pontos[0];
    const ultimo = pontos[pontos.length - 1];
    if (!primeiro || !ultimo || primeiro[0] !== ultimo[0] || primeiro[1] !== ultimo[1]) {
      return { ok: false, erro: "coordenadas" };
    }
    aneis.push(pontos);
  }
  const externo = aneis[0];
  if (!externo) return { ok: false, erro: "coordenadas" };
  const areaHa = areaAnelHa(externo);
  if (!(areaHa > 0)) return { ok: false, erro: "coordenadas" };
  return { ok: true, poligono: { type: "Polygon", coordinates: aneis }, areaHa };
}

/** Lê toneladas digitadas: "1250", "1250,5" e "1.250,5" em português; "1250.5" e "1,250.5" em inglês. */
export function lerVolume(texto: string, lang: "pt" | "en"): number | null {
  const t = texto.trim().replace(/\s/g, "");
  if (!/^[\d.,]+$/.test(t)) return null;
  let normal: string;
  if (lang === "pt") {
    normal = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t.replace(",", ".");
  } else {
    normal = t.replace(/,/g, "");
  }
  if (!/^\d+(\.\d+)?$/.test(normal)) return null;
  const n = Number(normal);
  return Number.isFinite(n) && n > 0 && n <= 10_000_000 ? n : null;
}
