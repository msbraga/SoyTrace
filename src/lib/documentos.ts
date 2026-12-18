import type { Tables } from "@/integrations/supabase/types";

export const TIPOS_DOCUMENTO = {
  area_declarada: { pt: "Área declarada", en: "Declared area" },
  recibo_car: { pt: "Recibo / número do CAR", en: "CAR receipt / number" },
  licenca_ambiental: { pt: "Licença ambiental", en: "Environmental licence" },
  nota_fiscal: { pt: "Nota fiscal", en: "Invoice" },
  certificado_fitossanitario: { pt: "Certificado fitossanitário", en: "Phytosanitary certificate" },
  laudo_qualidade: { pt: "Laudo de qualidade", en: "Quality report" },
  certificado_origem: { pt: "Certificado de origem", en: "Certificate of origin" },
  outros: { pt: "Outros", en: "Other" },
} as const;
export type TipoDoc = keyof typeof TIPOS_DOCUMENTO;
export const OBRIGATORIOS: TipoDoc[] = [
  "area_declarada",
  "nota_fiscal",
  "certificado_fitossanitario",
];
export const MAX_ARQUIVO = 20 * 1024 * 1024;
export const MIME_EXT: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  geojson: "application/geo+json",
  json: "application/json",
  kml: "application/vnd.google-earth.kml+xml",
  zip: "application/zip",
};
export type Documento = Omit<Tables<"documentos">, "poligono"> & {
  vigente: boolean;
  codigo: string;
};
export type DocFiltros = {
  lote?: string | undefined;
  tipo?: string | undefined;
  status?: string | undefined;
  de?: string | undefined;
  ate?: string | undefined;
  pagina?: number | undefined;
};
export function extensao(nome: string) {
  return nome.split(".").pop()?.toLowerCase() ?? "";
}
export function validarArquivo(nome: string, tamanho: number, tipo: TipoDoc) {
  if (tamanho <= 0 || tamanho > MAX_ARQUIVO) throw new Error("TAMANHO_ARQUIVO_INVALIDO");
  const permitidos =
    tipo === "area_declarada" ? ["geojson", "json", "kml", "zip"] : ["pdf", "jpg", "jpeg", "png"];
  if (!permitidos.includes(extensao(nome))) throw new Error("FORMATO_INVALIDO");
}
export function hojeBrasil(agora = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(agora);
}
export function diasParaVencer(validade: string, hoje = hojeBrasil()) {
  return Math.round(
    (Date.parse(validade + "T12:00:00Z") - Date.parse(hoje + "T12:00:00Z")) / 86400000,
  );
}
export function statusDocumento(
  d: Pick<Documento, "excluido_em" | "vigente" | "validade">,
  hoje = hojeBrasil(),
) {
  if (d.excluido_em) return "excluido";
  if (!d.vigente) return "historico";
  if (d.validade) {
    const dias = diasParaVencer(d.validade, hoje);
    if (dias < 0) return "vencido";
    if (dias <= 30) return "a_vencer";
  }
  return "vigente";
}
export function tipoLabel(tipo: string, tr: (pt: string, en: string) => string) {
  const t = TIPOS_DOCUMENTO[tipo as TipoDoc];
  return t ? tr(t.pt, t.en) : tipo;
}
export const ACOES_AUDITORIA: Record<string, { pt: string; en: string }> = {
  upload: { pt: "Upload", en: "Upload" },
  nova_versao: { pt: "Nova versão", en: "New version" },
  exclusao: { pt: "Exclusão", en: "Deletion" },
  visualizacao: { pt: "Visualização", en: "View" },
  download: { pt: "Download", en: "Download" },
  verificacao_executada: { pt: "Verificação ambiental executada", en: "Environmental check run" },
  area_oficial: { pt: "Área oficial alterada", en: "Official area changed" },
  vinculo_criado: { pt: "Vínculo criado", en: "Link created" },
  vinculo_encerrado: { pt: "Vínculo encerrado", en: "Link ended" },
  vinculo_aceite: { pt: "Resposta ao convite", en: "Invitation response" },
  INSERT: { pt: "Registro criado", en: "Record created" },
  UPDATE: { pt: "Registro atualizado", en: "Record updated" },
  DELETE: { pt: "Registro removido", en: "Record removed" },
};
