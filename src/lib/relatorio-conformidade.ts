import {
  aneis,
  AVISO,
  limites,
  MOTIVO_LABEL,
  RESULTADO_LABEL,
  type Geo,
  type Modo,
  type Motivo,
  type Prodes,
  type Resultado,
} from "./conformidade";

export type DadosRelatorio = {
  codigo: string;
  fazenda: string;
  talhao: string;
  car: string;
  verificadoEm: string;
  resultado: Resultado;
  modo: Modo;
  areaDeclaradaHa: number;
  areaCultivadaHa: number;
  pctDivergente: number;
  perdaDentroHa: number;
  perdaEntornoHa: number;
  motivos: Motivo[];
  explicacao: string;
  periodoAntes: string;
  periodoDepois: string;
  prodes: Prodes | null;
  documento: string;
  metodo: string;
  declarado: Geo;
  detectado: Geo | null;
  perda: Geo | null;
};

const COR: Record<Resultado, [number, number, number]> = {
  conforme: [74, 139, 50],
  atencao: [224, 168, 46],
  nao_conforme: [192, 57, 43],
};

export async function gerarRelatorio(d: DadosRelatorio, lang: "pt" | "en") {
  const { jsPDF } = await import("jspdf");
  const t = (pt: string, en: string) => (lang === "pt" ? pt : en);
  const num = (v: number, c = 2) =>
    new Intl.NumberFormat(lang === "pt" ? "pt-BR" : "en-US", { maximumFractionDigits: c }).format(v);
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const M = 16,
    L = 210 - 2 * M;
  let y = 18;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  pdf.setTextColor(11, 61, 28);
  pdf.text("SoyTrace", M, y);
  pdf.setFontSize(12);
  pdf.text(t("Relatório de conformidade ambiental", "Environmental compliance report"), M, (y += 7));
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(91, 107, 91);
  pdf.text(
    t(
      "Verificação de ausência de desmatamento após 31/12/2020",
      "Check for absence of deforestation after 31 Dec 2020",
    ),
    M,
    (y += 5),
  );
  y += 5;
  if (d.modo === "demonstracao") {
    pdf.setFillColor(244, 238, 221);
    pdf.rect(M, y, L, 9, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(116, 80, 12);
    pdf.text(
      t(
        "DEMONSTRAÇÃO — valores simulados; nenhuma imagem de satélite foi consultada.",
        "DEMONSTRATION — simulated values; no satellite imagery was queried.",
      ),
      M + 3,
      y + 6,
    );
    y += 13;
  }
  const cor = COR[d.resultado];
  pdf.setFillColor(...cor);
  pdf.roundedRect(M, y, 62, 11, 2, 2, "F");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  if (d.resultado === "atencao") pdf.setTextColor(31, 42, 31);
  else pdf.setTextColor(255, 255, 255);
  pdf.text(RESULTADO_LABEL[d.resultado][lang].toUpperCase(), M + 31, y + 7.3, { align: "center" });
  pdf.setTextColor(31, 42, 31);
  pdf.setFontSize(10);
  pdf.text(`${t("Lote", "Batch")} ${d.codigo}`, M + 68, y + 4.5);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.text(`${t("Verificado em", "Checked on")} ${d.verificadoEm}`, M + 68, y + 9.5);
  y += 17;
  const linhas: [string, string][] = [
    [t("Fazenda / talhão", "Farm / plot"), `${d.fazenda} / ${d.talhao}`],
    [t("Número do CAR", "CAR number"), d.car],
    [t("Documento usado", "Document used"), d.documento],
    [t("Área declarada", "Declared area"), `${num(d.areaDeclaradaHa)} ha`],
    [t("Área cultivada detectada", "Detected cultivated area"), `${num(d.areaCultivadaHa)} ha`],
    [t("Área divergente", "Diverging area"), `${num(d.pctDivergente, 1)}%`],
    [t("Perda de vegetação dentro da área", "Vegetation loss inside the area"), `${num(d.perdaDentroHa)} ha`],
    [t("Perda de vegetação no entorno (500 m)", "Vegetation loss in surroundings (500 m)"), `${num(d.perdaEntornoHa)} ha`],
    [t("Imagens: antes / depois", "Imagery: before / after"), `${d.periodoAntes} / ${d.periodoDepois}`],
    [
      "PRODES (INPE)",
      !d.prodes?.consultado
        ? t("Não consultado", "Not queried")
        : d.prodes.sobrepoe
          ? t(
              `${d.prodes.poligonos} polígono(s) pós-2020 tocam a área (${d.prodes.anos.join(", ")})`,
              `${d.prodes.poligonos} post-2020 polygon(s) touch the area (${d.prodes.anos.join(", ")})`,
            )
          : d.prodes.sobrepoe === false
            ? t("Sem sobreposição pós-2020", "No post-2020 overlap")
            : t("Consulta incompleta", "Incomplete query"),
    ],
  ];
  pdf.setFontSize(9);
  for (const [k, v] of linhas) {
    pdf.setTextColor(91, 107, 91);
    pdf.text(k, M, y);
    pdf.setTextColor(31, 42, 31);
    const partes = pdf.splitTextToSize(v, L - 72) as string[];
    pdf.text(partes, M + 72, y);
    y += 5 * partes.length;
  }
  y += 3;
  // Mapa vetorial
  const [o, s, l, n] = limites(d.perda ? { type: "MultiPolygon", coordinates: [...aneis(d.declarado), ...aneis(d.perda)] } : d.declarado);
  const kx = Math.cos((((s + n) / 2) * Math.PI) / 180);
  const larg = Math.max((l - o) * kx, 1e-6),
    alt = Math.max(n - s, 1e-6);
  const H = 78;
  const esc = Math.min((L - 8) / larg, (H - 8) / alt);
  const ox = M + (L - larg * esc) / 2,
    oy = y + (H - alt * esc) / 2;
  const px = (x: number) => ox + (x - o) * kx * esc;
  const py = (v: number) => oy + (n - v) * esc;
  pdf.setDrawColor(227, 224, 208);
  pdf.setFillColor(250, 250, 246);
  pdf.rect(M, y, L, H, "FD");
  const desenhar = (g: Geo | null, estilo: "F" | "S") => {
    if (!g) return;
    for (const p of aneis(g)) {
      const anel = p[0];
      if (!anel || anel.length < 3) continue;
      const pts = anel.map(([x = 0, v = 0]) => [px(x), py(v)] as const);
      const deltas = pts.slice(1).map((q, i) => [q[0] - pts[i]![0], q[1] - pts[i]![1]]);
      pdf.lines(deltas, pts[0]![0], pts[0]![1], [1, 1], estilo, true);
    }
  };
  pdf.setFillColor(183, 212, 160);
  desenhar(d.detectado, "F");
  pdf.setFillColor(192, 57, 43);
  desenhar(d.perda, "F");
  pdf.setDrawColor(11, 61, 28);
  pdf.setLineWidth(0.6);
  desenhar(d.declarado, "S");
  pdf.setLineWidth(0.2);
  y += H + 5;
  pdf.setFontSize(8);
  const legenda: [[number, number, number], string, boolean][] = [
    [[11, 61, 28], t("Área declarada", "Declared area"), false],
    [[183, 212, 160], t("Cultivo detectado", "Detected cultivation"), true],
    [[192, 57, 43], t("Perda de vegetação após 2020", "Vegetation loss after 2020"), true],
  ];
  let lx = M;
  for (const [c, rot, cheio] of legenda) {
    pdf.setDrawColor(...c);
    pdf.setFillColor(...c);
    pdf.rect(lx, y - 2.6, 4, 3, cheio ? "F" : "S");
    pdf.setTextColor(31, 42, 31);
    pdf.text(rot, lx + 5.5, y);
    lx += 9 + pdf.getTextWidth(rot);
  }
  y += 8;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10);
  pdf.text(t("Explicação", "Explanation"), M, y);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  const texto = [
    d.explicacao,
    ...d.motivos.map((m) => `• ${MOTIVO_LABEL[m][lang]}`),
  ].flatMap((p) => pdf.splitTextToSize(p, L) as string[]);
  for (const linha of texto) {
    y += 4.6;
    if (y > 272) {
      pdf.addPage();
      y = 20;
    }
    pdf.text(linha, M, y);
  }
  const paginas = pdf.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    pdf.setPage(i);
    pdf.setDrawColor(227, 224, 208);
    pdf.line(M, 280, 210 - M, 280);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(31, 42, 31);
    pdf.text(AVISO[lang], M, 285);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(91, 107, 91);
    pdf.text(`${t("Método", "Method")} ${d.metodo} · ${i}/${paginas}`, 210 - M, 290, { align: "right" });
  }
  return pdf.output("blob");
}
