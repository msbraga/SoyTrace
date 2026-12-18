import type { MultiPolygon, Polygon } from "geojson";

export const METODO_VERSAO = "ndvi-s2-v1";
export const DATA_CORTE = "2020-12-31";
export const AVISO = {
  pt: "Análise automatizada de apoio; não substitui certificação oficial.",
  en: "Automated supporting analysis; it does not replace official certification.",
} as const;

export type Resultado = "conforme" | "atencao" | "nao_conforme";
export type Modo = "real" | "demonstracao";
export type Motivo =
  | "PERDA_DENTRO"
  | "PRODES"
  | "DIVERGENCIA_ALTA"
  | "PERDA_ENTORNO"
  | "DIVERGENCIA_MEDIA"
  | "IMAGENS_INSUFICIENTES"
  | "PRODES_INDISPONIVEL";

/** Limites aprovados pela usuária para o status. */
export const LIMITES = {
  perdaHa: 1,
  perdaPct: 1,
  entornoHa: 1,
  divergenciaAtencao: 10,
  divergenciaNaoConforme: 25,
} as const;

export const RESULTADO_LABEL: Record<Resultado, { pt: string; en: string }> = {
  conforme: { pt: "Conforme", en: "Compliant" },
  atencao: { pt: "Atenção", en: "Attention" },
  nao_conforme: { pt: "Não conforme", en: "Non-compliant" },
};

export const MOTIVO_LABEL: Record<Motivo, { pt: string; en: string }> = {
  PERDA_DENTRO: {
    pt: "Perda de vegetação após 2020 dentro da área declarada acima do limite (1 ha ou 1%).",
    en: "Vegetation loss after 2020 inside the declared area above the limit (1 ha or 1%).",
  },
  PRODES: {
    pt: "Polígono de desmatamento PRODES posterior a 2020 sobrepõe a área declarada.",
    en: "A PRODES deforestation polygon dated after 2020 overlaps the declared area.",
  },
  DIVERGENCIA_ALTA: {
    pt: "Área cultivada detectada diverge mais de 25% da área declarada.",
    en: "Detected cultivated area differs from the declared area by more than 25%.",
  },
  PERDA_ENTORNO: {
    pt: "Perda de vegetação após 2020 no entorno da área declarada.",
    en: "Vegetation loss after 2020 in the surroundings of the declared area.",
  },
  DIVERGENCIA_MEDIA: {
    pt: "Área cultivada detectada diverge entre 10% e 25% da área declarada.",
    en: "Detected cultivated area differs from the declared area by 10% to 25%.",
  },
  IMAGENS_INSUFICIENTES: {
    pt: "Imagens sem nuvens insuficientes para medir a área com segurança.",
    en: "Not enough cloud-free imagery to measure the area reliably.",
  },
  PRODES_INDISPONIVEL: {
    pt: "O cruzamento com o PRODES não pôde ser concluído nesta execução.",
    en: "The PRODES cross-check could not be completed in this run.",
  },
};

export type Medidas = {
  areaDeclaradaHa: number;
  areaCultivadaHa: number;
  perdaDentroHa: number;
  perdaEntornoHa: number;
  /** null quando o PRODES não foi consultado ou não respondeu. */
  prodesSobrepoe: boolean | null;
  /** true quando o PRODES deveria ter sido consultado e falhou. */
  prodesFalhou?: boolean;
  imagensInsuficientes: boolean;
};

export function pctDivergente(declaradaHa: number, cultivadaHa: number) {
  if (!(declaradaHa > 0)) return 100;
  return Math.min(100, (Math.abs(cultivadaHa - declaradaHa) / declaradaHa) * 100);
}

export function classificar(m: Medidas) {
  const divergente = pctDivergente(m.areaDeclaradaHa, m.areaCultivadaHa);
  const pctPerda =
    m.areaDeclaradaHa > 0 ? Math.min(100, (m.perdaDentroHa / m.areaDeclaradaHa) * 100) : 0;
  const graves: Motivo[] = [];
  const alertas: Motivo[] = [];
  if (m.prodesSobrepoe) graves.push("PRODES");
  if (m.imagensInsuficientes) alertas.push("IMAGENS_INSUFICIENTES");
  else {
    if (m.perdaDentroHa >= LIMITES.perdaHa || pctPerda >= LIMITES.perdaPct)
      graves.push("PERDA_DENTRO");
    if (divergente > LIMITES.divergenciaNaoConforme) graves.push("DIVERGENCIA_ALTA");
    else if (divergente > LIMITES.divergenciaAtencao) alertas.push("DIVERGENCIA_MEDIA");
    if (m.perdaEntornoHa >= LIMITES.entornoHa) alertas.push("PERDA_ENTORNO");
  }
  const resultado: Resultado = graves.length ? "nao_conforme" : alertas.length ? "atencao" : "conforme";
  const motivos: Motivo[] = [...graves, ...alertas];
  if (m.prodesFalhou) motivos.push("PRODES_INDISPONIVEL");
  return { resultado, motivos, pctDivergente: divergente, pctPerda };
}

export type ResumoExplicacao = Medidas & {
  resultado: Resultado;
  motivos: Motivo[];
  pctDivergente: number;
  modo: Modo;
  periodoAntes: string;
  periodoDepois: string;
};

const n = (v: number, lang: "pt" | "en", casas = 1) =>
  new Intl.NumberFormat(lang === "pt" ? "pt-BR" : "en-US", {
    maximumFractionDigits: casas,
  }).format(v);

/** Texto usado quando a IA não está configurada ou não responde. */
export function explicacaoPadrao(r: ResumoExplicacao, lang: "pt" | "en") {
  const rot = RESULTADO_LABEL[r.resultado][lang];
  if (lang === "pt")
    return [
      r.modo === "demonstracao"
        ? "Resultado de demonstração, com valores simulados: nenhuma imagem de satélite foi consultada."
        : `Comparação de imagens Sentinel-2 de ${r.periodoAntes} com ${r.periodoDepois}.`,
      `Status: ${rot}.`,
      `A área declarada tem ${n(r.areaDeclaradaHa, lang)} ha e a área cultivada detectada tem ${n(r.areaCultivadaHa, lang)} ha, uma divergência de ${n(r.pctDivergente, lang)}%.`,
      `Perda de vegetação após 31/12/2020: ${n(r.perdaDentroHa, lang, 2)} ha dentro da área e ${n(r.perdaEntornoHa, lang, 2)} ha no entorno.`,
      r.motivos.length ? "" : "Nenhum dos limites de alerta foi atingido.",
    ]
      .filter(Boolean)
      .join(" ");
  return [
    r.modo === "demonstracao"
      ? "Demonstration result with simulated values: no satellite imagery was queried."
      : `Comparison of Sentinel-2 imagery from ${r.periodoAntes} with ${r.periodoDepois}.`,
    `Status: ${rot}.`,
    `The declared area is ${n(r.areaDeclaradaHa, lang)} ha and the detected cultivated area is ${n(r.areaCultivadaHa, lang)} ha, a ${n(r.pctDivergente, lang)}% difference.`,
    `Vegetation loss after 31 Dec 2020: ${n(r.perdaDentroHa, lang, 2)} ha inside the area and ${n(r.perdaEntornoHa, lang, 2)} ha in the surroundings.`,
    r.motivos.length ? "" : "None of the alert thresholds were reached.",
  ]
    .filter(Boolean)
    .join(" ");
}

export type Geo = Polygon | MultiPolygon;
export type Prodes = {
  consultado: boolean;
  sobrepoe: boolean | null;
  poligonos: number;
  anos: number[];
  falhou?: boolean;
};
export type Selo = {
  resultado: Resultado;
  modo: Modo;
  verificado_em: string;
  atual: boolean;
} | null;

export function aneis(g: Geo): number[][][][] {
  return g.type === "Polygon" ? [g.coordinates] : g.coordinates;
}
export function limites(g: Geo): [number, number, number, number] {
  let a = Infinity,
    b = Infinity,
    c = -Infinity,
    d = -Infinity;
  for (const p of aneis(g))
    for (const r of p)
      for (const [x, y] of r) {
        if (x === undefined || y === undefined) continue;
        if (x < a) a = x;
        if (y < b) b = y;
        if (x > c) c = x;
        if (y > d) d = y;
      }
  return [a, b, c, d];
}
