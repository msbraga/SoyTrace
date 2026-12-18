import { area } from "@turf/area";
import { booleanIntersects } from "@turf/boolean-intersects";
import type { MultiPolygon, Polygon } from "geojson";
import { z } from "zod";
import {
  aneis,
  classificar,
  explicacaoPadrao,
  limites,
  METODO_VERSAO,
  type Geo,
  type Modo,
  type Prodes,
  type ResumoExplicacao,
} from "./conformidade";
import { decodificarPng, rasterParaPoligono } from "./conformidade-raster";

export type Analise = {
  modo: Modo;
  areaCultivadaHa: number;
  perdaDentroHa: number;
  perdaEntornoHa: number;
  poligonoDetectado: Geo | null;
  poligonoPerda: Geo | null;
  periodoAntes: string;
  periodoDepois: string;
  cenas: Record<string, unknown>;
  prodes: Prodes;
  imagensInsuficientes: boolean;
};

export function chaves() {
  return {
    satelite: Boolean(process.env["COPERNICUS_CLIENT_ID"] && process.env["COPERNICUS_CLIENT_SECRET"]),
    ia: Boolean(process.env["OPENAI_API_KEY"]),
  };
}

function sorteio(semente: string) {
  let h = 2166136261;
  for (let i = 0; i < semente.length; i++) h = Math.imul(h ^ semente.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function quadrado(lon: number, lat: number, ladoM: number): Polygon {
  const dLat = ladoM / 111320 / 2;
  const dLon = ladoM / (111320 * Math.cos((lat * Math.PI) / 180)) / 2;
  const f = (v: number) => Math.round(v * 1e6) / 1e6;
  return {
    type: "Polygon",
    coordinates: [
      [
        [f(lon - dLon), f(lat - dLat)],
        [f(lon + dLon), f(lat - dLat)],
        [f(lon + dLon), f(lat + dLat)],
        [f(lon - dLon), f(lat + dLat)],
        [f(lon - dLon), f(lat - dLat)],
      ],
    ],
  };
}

/** Resultado simulado e repetível para o mesmo documento. Nada aqui vem de satélite. */
export function analiseDemonstracao(poligono: Geo, areaHa: number, semente: string): Analise {
  const r = sorteio(semente);
  const divergencia = 0.02 + r() * 0.14;
  const fator = Math.sqrt(1 - divergencia);
  const coords = aneis(poligono).map((p) => {
    const [a, b, c, d] = limites({ type: "Polygon", coordinates: p });
    const cx = (a + c) / 2,
      cy = (b + d) / 2;
    return p.map((anel) =>
      anel.map(([x = 0, y = 0]) => [
        Math.round((cx + (x - cx) * fator) * 1e6) / 1e6,
        Math.round((cy + (y - cy) * fator) * 1e6) / 1e6,
      ]),
    );
  });
  const detectado: MultiPolygon = { type: "MultiPolygon", coordinates: coords };
  const [oeste, sul, leste, norte] = limites(poligono);
  const cenario = r();
  let perdaDentroHa = 0,
    perdaEntornoHa = 0,
    perda: Geo | null = null;
  const latMeio = (sul + norte) / 2;
  if (cenario >= 0.9) {
    perdaDentroHa = Math.min(areaHa * 0.2, 1.2 + r() * 1.3);
    perda = quadrado((oeste + leste) / 2, latMeio, Math.sqrt(perdaDentroHa * 10000));
  } else if (cenario >= 0.7) {
    perdaEntornoHa = 1.2 + r() * 1.8;
    const lado = Math.sqrt(perdaEntornoHa * 10000);
    const desloc = (lado / 2 + 150) / (111320 * Math.cos((latMeio * Math.PI) / 180));
    perda = quadrado(leste + desloc, latMeio, lado);
  }
  return {
    modo: "demonstracao",
    areaCultivadaHa: Math.min(area(detectado) / 10000, areaHa),
    perdaDentroHa,
    perdaEntornoHa,
    poligonoDetectado: detectado,
    poligonoPerda: perda,
    periodoAntes: "jun–set 2020 (simulado)",
    periodoDepois: "estação seca mais recente (simulado)",
    cenas: { simulado: true },
    prodes: { consultado: false, sobrepoe: null, poligonos: 0, anos: [] },
    imagensInsuficientes: false,
  };
}

const EVALSCRIPT = `//VERSION=3
function setup(){var b=["B04","B08","SCL","dataMask"];return{input:[{datasource:"antes",bands:b},{datasource:"seca",bands:b},{datasource:"safra",bands:b}],output:{bands:1,sampleType:"UINT8"},mosaicking:"ORBIT"}}
function serie(s){var v=[];for(var i=0;i<s.length;i++){var p=s[i];if(p.dataMask===1&&(p.SCL===4||p.SCL===5||p.SCL===6)&&(p.B08+p.B04)>0){v.push((p.B08-p.B04)/(p.B08+p.B04))}}v.sort(function(a,b){return a-b});return v}
function med(v){return v[Math.floor(v.length/2)]}
function evaluatePixel(samples){var a=serie(samples.antes),s=serie(samples.seca),f=serie(samples.safra);if(a.length<2||s.length<2){return[4]}var na=med(a),ns=med(s);if(na>=0.6&&ns<=0.4&&na-ns>=0.25){return[3]}if(f.length>=1&&f[f.length-1]>=0.7&&ns<=0.45){return[2]}return[1]}`;

export function periodos(agora = new Date()) {
  const ano = agora.getUTCMonth() >= 9 ? agora.getUTCFullYear() : agora.getUTCFullYear() - 1;
  const iso = (d: string) => `${d}T00:00:00Z`;
  return {
    antes: { from: iso("2020-06-01"), to: iso("2020-09-30") },
    seca: { from: iso(`${ano}-06-01`), to: iso(`${ano}-09-30`) },
    safra: { from: iso(`${ano - 1}-12-01`), to: iso(`${ano}-03-15`) },
    ano,
  };
}

async function buscar(url: string, init: RequestInit, ms: number) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: c.signal });
  } finally {
    clearTimeout(t);
  }
}

async function analiseSatelite(poligono: Geo, areaHa: number): Promise<Analise> {
  let a: Analise;
  try {
    a = await medirSatelite(poligono, areaHa);
  } catch (e) {
    if (!(e instanceof Error && e.message === "SATELITE_INDISPONIVEL"))
      console.error("Copernicus", e instanceof Error ? e.message : "erro");
    throw new Error("SATELITE_INDISPONIVEL");
  }
  return { ...a, prodes: await consultarProdes(poligono) };
}

async function medirSatelite(poligono: Geo, areaHa: number): Promise<Analise> {
  const token = await buscar(
    "https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: process.env["COPERNICUS_CLIENT_ID"] ?? "",
        client_secret: process.env["COPERNICUS_CLIENT_SECRET"] ?? "",
      }),
    },
    20000,
  );
  if (!token.ok) {
    console.error("Copernicus token", token.status);
    throw new Error("SATELITE_INDISPONIVEL");
  }
  const acesso = z.object({ access_token: z.string() }).parse(await token.json()).access_token;
  const [o, s, l, n] = limites(poligono);
  const latMeio = (s + n) / 2;
  const mLon = 111320 * Math.cos((latMeio * Math.PI) / 180);
  const margemLat = 500 / 111320,
    margemLon = 500 / mLon;
  const bbox: [number, number, number, number] = [o - margemLon, s - margemLat, l + margemLon, n + margemLat];
  const larguraM = (bbox[2] - bbox[0]) * mLon,
    alturaM = (bbox[3] - bbox[1]) * 111320;
  const escala = Math.max(1, Math.max(larguraM, alturaM) / 10 / 512);
  const largura = Math.max(16, Math.round(larguraM / 10 / escala)),
    altura = Math.max(16, Math.round(alturaM / 10 / escala));
  const pixelHa = ((larguraM / largura) * (alturaM / altura)) / 10000;
  const p = periodos();
  const pedir = async (comGeometria: boolean) => {
    const r = await buscar(
      "https://sh.dataspace.copernicus.eu/api/v1/process",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${acesso}`,
          "Content-Type": "application/json",
          Accept: "image/png",
        },
        body: JSON.stringify({
          input: {
            bounds: {
              bbox,
              ...(comGeometria ? { geometry: poligono } : {}),
              properties: { crs: "http://www.opengis.net/def/crs/OGC/1.3/CRS84" },
            },
            data: (["antes", "seca", "safra"] as const).map((id) => ({
              type: "sentinel-2-l2a",
              id,
              dataFilter: { timeRange: p[id], maxCloudCoverage: 60 },
            })),
          },
          output: {
            width: largura,
            height: altura,
            responses: [{ identifier: "default", format: { type: "image/png" } }],
          },
          evalscript: EVALSCRIPT,
        }),
      },
      60000,
    );
    if (!r.ok) {
      console.error("Copernicus process", r.status, (await r.text()).slice(0, 500));
      throw new Error("SATELITE_INDISPONIVEL");
    }
    const png = decodificarPng(new Uint8Array(await r.arrayBuffer()));
    if (png.largura !== largura || png.altura !== altura) throw new Error("SATELITE_INDISPONIVEL");
    return png.pixels;
  };
  const [dentro, tudo] = await Promise.all([pedir(true), pedir(false)]);
  let total = 0,
    semDado = 0,
    cultivo = 0,
    perdaD = 0,
    perdaE = 0;
  const mCultivo = new Uint8Array(dentro.length),
    mPerda = new Uint8Array(dentro.length);
  for (let i = 0; i < dentro.length; i++) {
    const v = dentro[i];
    if (v) {
      total++;
      if (v === 4) semDado++;
      else if (v === 2) {
        cultivo++;
        mCultivo[i] = 1;
      } else if (v === 3) {
        perdaD++;
        mPerda[i] = 1;
      }
    } else if (tudo[i] === 3) {
      perdaE++;
      mPerda[i] = 1;
    }
  }
  // A grade aproxima a borda; a área declarada corrige a escala das medições internas.
  const ajuste = total > 0 ? areaHa / (total * pixelHa) : 1;
  return {
    modo: "real",
    areaCultivadaHa: Math.min(areaHa, cultivo * pixelHa * ajuste),
    perdaDentroHa: perdaD * pixelHa * ajuste,
    perdaEntornoHa: perdaE * pixelHa,
    poligonoDetectado: rasterParaPoligono(mCultivo, largura, altura, bbox),
    poligonoPerda: rasterParaPoligono(mPerda, largura, altura, bbox),
    periodoAntes: "jun–set 2020",
    periodoDepois: `jun–set ${p.ano}`,
    cenas: {
      colecao: "Sentinel-2 L2A",
      antes: p.antes,
      seca: p.seca,
      safra: p.safra,
      resolucao_m: Math.round(10 * escala),
      pixels_validos_pct: total ? Math.round((1 - semDado / total) * 1000) / 10 : 0,
      nuvens_max_pct: 60,
    },
    prodes: { consultado: false, sobrepoe: null, poligonos: 0, anos: [] },
    imagensInsuficientes: total === 0 || semDado / total > 0.3,
  };
}

const CAMADAS_PRODES = [
  "prodes-amazon-nb:yearly_deforestation_biome",
  "prodes-cerrado-nb:yearly_deforestation",
  "prodes-mata-atlantica-nb:yearly_deforestation",
  "prodes-pantanal-nb:yearly_deforestation",
  "prodes-caatinga-nb:yearly_deforestation",
  "prodes-pampa-nb:yearly_deforestation",
];

/** Polígonos PRODES (INPE/TerraBrasilis) de 2021 em diante que tocam a área declarada. */
export async function consultarProdes(poligono: Geo): Promise<Prodes> {
  const [o, s, l, n] = limites(poligono);
  const filtro = encodeURIComponent(`BBOX(geom,${o},${s},${l},${n}) AND year>=2021`);
  const respostas = await Promise.all(
    CAMADAS_PRODES.map(async (camada) => {
      try {
        const r = await buscar(
          `https://terrabrasilis.dpi.inpe.br/geoserver/${camada.split(":")[0]}/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=${camada}&outputFormat=application/json&maxFeatures=300&CQL_FILTER=${filtro}`,
          { headers: { Accept: "application/json" } },
          15000,
        );
        if (!r.ok) return null;
        return z
          .object({
            features: z.array(
              z.object({
                geometry: z.object({ type: z.string(), coordinates: z.unknown() }).nullable(),
                properties: z.object({ year: z.number().optional() }).passthrough().nullable(),
              }),
            ),
          })
          .parse(await r.json()).features;
      } catch {
        return null;
      }
    }),
  );
  const anos = new Set<number>();
  let poligonos = 0;
  for (const lista of respostas)
    for (const f of lista ?? []) {
      if (!f.geometry || !["Polygon", "MultiPolygon"].includes(f.geometry.type)) continue;
      try {
        if (!booleanIntersects(f.geometry as Geo, poligono)) continue;
      } catch {
        continue;
      }
      poligonos++;
      if (f.properties?.year) anos.add(f.properties.year);
    }
  const falhou = respostas.some((x) => x === null);
  const todasFalharam = respostas.every((x) => x === null);
  return {
    consultado: !todasFalharam,
    sobrepoe: poligonos > 0 ? true : falhou ? null : false,
    poligonos,
    anos: [...anos].sort(),
    ...(falhou ? { falhou: true } : {}),
  };
}

/** A IA recebe só os números calculados e devolve o texto; não mede nada. */
async function explicarComIA(resumo: ResumoExplicacao) {
  const chave = process.env["OPENAI_API_KEY"];
  if (!chave) return null;
  try {
    const r = await buscar(
      "https://api.openai.com/v1/chat/completions",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: process.env["OPENAI_MODEL"] ?? "gpt-4o-mini",
          temperature: 0.2,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content:
                'Você explica, em linguagem simples, o resultado de uma verificação automatizada de desmatamento em área de soja no Brasil (marco: 31/12/2020). Use SOMENTE os números e motivos recebidos; não invente medições, causas ou conclusões legais. Se modo for "demonstracao", diga logo no início que os valores são simulados. Termine lembrando que a análise é de apoio e não substitui certificação oficial. Responda em JSON: {"pt": "...", "en": "..."}, cada texto com até 120 palavras.',
            },
            { role: "user", content: JSON.stringify(resumo) },
          ],
        }),
      },
      20000,
    );
    if (!r.ok) {
      console.error("OpenAI", r.status);
      return null;
    }
    const corpo = z
      .object({ choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1) })
      .parse(await r.json());
    return z
      .object({ pt: z.string().min(20).max(4000), en: z.string().min(20).max(4000) })
      .parse(JSON.parse(corpo.choices[0]?.message.content ?? ""));
  } catch (e) {
    console.error("OpenAI", e instanceof Error ? e.message : "erro");
    return null;
  }
}

export async function verificar(poligono: Geo, areaHa: number, semente: string) {
  const a = chaves().satelite
    ? await analiseSatelite(poligono, areaHa)
    : analiseDemonstracao(poligono, areaHa, semente);
  const medidas = {
    areaDeclaradaHa: areaHa,
    areaCultivadaHa: a.areaCultivadaHa,
    perdaDentroHa: a.perdaDentroHa,
    perdaEntornoHa: a.perdaEntornoHa,
    prodesSobrepoe: a.prodes.sobrepoe,
    prodesFalhou: a.modo === "real" && Boolean(a.prodes.falhou),
    imagensInsuficientes: a.imagensInsuficientes,
  };
  const c = classificar(medidas);
  const resumo: ResumoExplicacao = {
    ...medidas,
    ...c,
    modo: a.modo,
    periodoAntes: a.periodoAntes,
    periodoDepois: a.periodoDepois,
  };
  const ia = await explicarComIA(resumo);
  const r2 = (v: number) => Math.round(v * 100) / 100;
  return {
    modo: a.modo,
    resultado: c.resultado,
    motivos: c.motivos,
    pct_perda: r2(c.pctPerda),
    pct_divergente: r2(c.pctDivergente),
    pct_sobreposicao: r2(areaHa > 0 ? Math.min(100, (a.areaCultivadaHa / areaHa) * 100) : 0),
    area_cultivada_ha: r2(a.areaCultivadaHa),
    perda_dentro_ha: r2(a.perdaDentroHa),
    perda_entorno_ha: r2(a.perdaEntornoHa),
    poligono_detectado: a.poligonoDetectado,
    poligono_perda: a.poligonoPerda,
    periodo_antes: a.periodoAntes,
    periodo_depois: a.periodoDepois,
    cenas: a.cenas,
    prodes: a.prodes,
    explicacao_pt: ia?.pt ?? explicacaoPadrao(resumo, "pt"),
    explicacao_en: ia?.en ?? explicacaoPadrao(resumo, "en"),
    relatorio: { explicacao_fonte: ia ? "openai" : "modelo_fixo" },
    metodo_versao: METODO_VERSAO,
  };
}
