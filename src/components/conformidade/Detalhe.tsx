import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Download, FlaskConical, Info, Loader2, Play, Satellite } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";

import { MapaConformidade } from "@/components/conformidade/MapaConformidade";
import { SeloConformidade } from "@/components/conformidade/SeloConformidade";
import { EmptyState, ErrorState, LoadingState } from "@/components/States";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import {
  AVISO,
  MOTIVO_LABEL,
  type Geo,
  type Modo,
  type Motivo,
  type Prodes,
  type Selo,
} from "@/lib/conformidade";
import { configuracaoConformidade, executarVerificacao } from "@/lib/conformidade.functions";
import { deliverFile } from "@/lib/download";
import { mensagemErro } from "@/lib/errors";
import { formatarData, useI18n } from "@/lib/i18n";
import type { AppRole } from "@/lib/labels";
import { verificacaoQuery, verificacoesQuery } from "@/lib/queries";

type LoteResumo = {
  id: string;
  codigo: string;
  produtor_id: string;
  faltantes: string[];
  selo: Selo;
  talhoes: { nome: string; fazendas: { nome: string; numero_car?: string } | null } | null;
};

const vistos = new Set<string>();

export function Aviso() {
  const { tr } = useI18n();
  return (
    <p
      role="note"
      className="flex items-start gap-2 rounded-xl border border-border bg-secondary px-4 py-3 text-sm font-medium text-foreground"
    >
      <Info className="mt-0.5 size-4 shrink-0 text-leaf-ink" aria-hidden="true" />
      {tr(AVISO.pt, AVISO.en)}
    </p>
  );
}

export function Detalhe({
  lote,
  userId,
  role,
  selecionada,
  onSelecionar,
}: {
  lote: LoteResumo;
  userId: string;
  role: AppRole | null;
  selecionada: string | undefined;
  onSelecionar: (id: string | undefined) => void;
}) {
  const { tr, locale, lang } = useI18n();
  const queryClient = useQueryClient();
  const ehDono = lote.produtor_id === userId;
  const podeVer = ehDono || role === "importador" || role === "admin";
  const { data: historico } = useSuspenseQuery(verificacoesQuery(lote.id));
  const id = selecionada ?? historico[0]?.id;
  const detalhe = useQuery({ ...verificacaoQuery(id ?? ""), enabled: Boolean(id) && podeVer });
  const buscarConfig = useServerFn(configuracaoConformidade);
  const config = useQuery({
    queryKey: ["conformidade", "config"],
    queryFn: () => buscarConfig(),
    enabled: podeVer,
    staleTime: 60_000,
  });
  const executar = useServerFn(executarVerificacao);
  const rodar = useMutation({
    mutationFn: () => executar({ data: { loteId: lote.id } }),
    onSuccess: async () => {
      toast.success(tr("Verificação concluída e registrada.", "Check finished and recorded."));
      onSelecionar(undefined);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["conformidade", lote.id] }),
        queryClient.invalidateQueries({ queryKey: ["lotes"] }),
        queryClient.invalidateQueries({ queryKey: ["lote", lote.id] }),
        queryClient.invalidateQueries({ queryKey: ["auditoria", lote.id] }),
      ]);
    },
    onError: (e) => toast.error(mensagemErro(e, tr)),
  });
  const v = detalhe.data;
  useEffect(() => {
    if (!v || vistos.has(v.id)) return;
    vistos.add(v.id);
    void supabase
      .rpc("registrar_acesso_verificacao", { _verificacao_id: v.id, _acao: "visualizacao" })
      .then((r) => {
        if (r.error) vistos.delete(v.id);
        else void queryClient.invalidateQueries({ queryKey: ["auditoria", lote.id] });
      });
  }, [v, lote.id, queryClient]);
  const baixar = useMutation({
    mutationFn: async () => {
      if (!v || !v.poligono_declarado) throw new Error("ARQUIVO_INDISPONIVEL");
      const { gerarRelatorio } = await import("@/lib/relatorio-conformidade");
      const doc = v.documentos;
      const blob = await gerarRelatorio(
        {
          codigo: lote.codigo,
          fazenda: lote.talhoes?.fazendas?.nome ?? "—",
          talhao: lote.talhoes?.nome ?? "—",
          car: lote.talhoes?.fazendas?.numero_car ?? "—",
          verificadoEm: formatarData(v.verificado_em, locale, true),
          resultado: v.resultado === "inconclusivo" ? "atencao" : v.resultado,
          modo: v.modo as Modo,
          areaDeclaradaHa: Number(v.area_declarada_ha ?? 0),
          areaCultivadaHa: Number(v.area_cultivada_ha ?? 0),
          pctDivergente: Number(v.pct_divergente ?? 0),
          perdaDentroHa: Number(v.perda_dentro_ha ?? 0),
          perdaEntornoHa: Number(v.perda_entorno_ha ?? 0),
          motivos: (v.motivos as Motivo[]).filter((m) => m in MOTIVO_LABEL),
          explicacao: (lang === "pt" ? v.explicacao_pt : v.explicacao_en) ?? "",
          periodoAntes: v.periodo_antes ?? "—",
          periodoDepois: v.periodo_depois ?? "—",
          prodes: v.prodes as Prodes | null,
          documento: doc ? `${doc.titulo || doc.nome_arquivo} (v${doc.versao})` : "—",
          metodo: v.metodo_versao ?? "—",
          declarado: v.poligono_declarado as unknown as Geo,
          detectado: v.poligono_detectado as unknown as Geo | null,
          perda: v.poligono_perda as unknown as Geo | null,
        },
        lang,
      );
      if (!(await deliverFile(blob, `conformidade-${lote.codigo}.pdf`))) return;
      const r = await supabase.rpc("registrar_acesso_verificacao", {
        _verificacao_id: v.id,
        _acao: "download",
      });
      if (r.error) throw r.error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["auditoria", lote.id] }),
    onError: (e) => toast.error(mensagemErro(e, tr)),
  });

  const num = (x: number | null, casas = 2) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: casas }).format(Number(x ?? 0));
  const semArea = lote.faltantes.includes("area_declarada");
  const prodes = (v?.prodes ?? null) as Prodes | null;
  const docAtual = v?.documentos ? v.documentos.oficial && !v.documentos.excluido_em : true;

  return (
    <>
      <Link
        to="/conformidade"
        className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {tr("Todos os lotes", "All batches")}
      </Link>
      <section className="rounded-2xl border border-border bg-card p-4 shadow-card sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {tr("Conformidade ambiental do lote", "Batch environmental compliance")}
            </p>
            <h1 className="font-mono text-2xl font-semibold text-primary sm:text-3xl">{lote.codigo}</h1>
            <p className="mt-1 truncate text-sm text-muted-foreground">
              {lote.talhoes?.fazendas?.nome ?? "—"} · {lote.talhoes?.nome ?? "—"}
            </p>
          </div>
          <SeloConformidade selo={lote.selo} grande />
        </div>
        {ehDono ? (
          <div className="mt-5 border-t border-border pt-4">
            <Button variant="cta" size="lg" disabled={semArea || rodar.isPending} onClick={() => rodar.mutate()}>
              {rodar.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Play aria-hidden="true" />}
              {rodar.isPending
                ? tr("Verificando…", "Checking…")
                : historico.length
                  ? tr("Executar nova verificação", "Run a new check")
                  : tr("Executar verificação", "Run check")}
            </Button>
            <p className="mt-2 text-sm text-muted-foreground">
              {semArea
                ? tr(
                    "Envie um documento de Área declarada válido e marcado como oficial para liberar a verificação.",
                    "Upload a valid Declared area document marked as official to enable the check.",
                  )
                : tr(
                    "Usa o polígono do documento oficial de Área declarada. Cada execução fica no histórico e no log.",
                    "Uses the polygon from the official Declared area document. Every run is kept in the history and the log.",
                  )}
            </p>
            {semArea ? (
              <Button asChild variant="outline" className="mt-3">
                <Link to="/lotes/$loteId" params={{ loteId: lote.id }} search={{ aba: "documentos" }}>
                  {tr("Abrir documentos do lote", "Open batch documents")}
                </Link>
              </Button>
            ) : null}
          </div>
        ) : null}
      </section>

      <div className="mt-4 space-y-4">
        <Aviso />
        {podeVer && config.data && !config.data.satelite ? (
          <p
            className="flex items-start gap-2 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-ink"
            data-testid="aviso-demonstracao"
          >
            <FlaskConical className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>{tr("Modo demonstração.", "Demonstration mode.")}</strong>{" "}
              {tr(
                "As chaves do Copernicus ainda não foram configuradas: os resultados são simulados e não vêm de imagens de satélite.",
                "The Copernicus keys are not configured yet: results are simulated and do not come from satellite imagery.",
              )}
            </span>
          </p>
        ) : null}

        {!podeVer ? (
          <EmptyState
            icon={Satellite}
            titulo={tr("Seu papel vê apenas o selo", "Your role only sees the badge")}
            descricao={tr(
              "O resultado detalhado fica disponível para o produtor e para o importador do lote.",
              "The detailed result is available to the batch's producer and importer.",
            )}
          />
        ) : !id ? (
          <EmptyState
            icon={Satellite}
            titulo={tr("Nenhuma verificação ainda", "No checks yet")}
            descricao={
              ehDono
                ? tr("Execute a primeira verificação deste lote.", "Run this batch's first check.")
                : tr("O produtor ainda não executou a verificação deste lote.", "The producer has not run a check for this batch yet.")
            }
          />
        ) : detalhe.isPending ? (
          <LoadingState linhas={2} />
        ) : detalhe.isError || !v ? (
          <ErrorState onRetry={() => void detalhe.refetch()} />
        ) : (
          <section className="rounded-2xl border border-border bg-card p-4 shadow-card sm:p-6" aria-labelledby="resultado">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 id="resultado" className="text-lg font-semibold">
                  {tr("Resultado", "Result")}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {formatarData(v.verificado_em, locale, true)} ·{" "}
                  {v.documentos
                    ? `${v.documentos.titulo || v.documentos.nome_arquivo} (v${v.documentos.versao})`
                    : tr("documento indisponível", "document unavailable")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <SeloConformidade
                  selo={{
                    resultado: v.resultado === "inconclusivo" ? "atencao" : v.resultado,
                    modo: v.modo as Modo,
                    atual: docAtual,
                  }}
                  grande
                />
                <Button variant="outline" disabled={baixar.isPending} onClick={() => baixar.mutate()}>
                  {baixar.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
                  {tr("Baixar relatório (PDF)", "Download report (PDF)")}
                </Button>
              </div>
            </div>
            {!docAtual ? (
              <p className="mt-3 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-ink">
                {tr(
                  "A Área declarada oficial mudou depois desta verificação. Execute uma nova verificação.",
                  "The official Declared area changed after this check. Run a new check.",
                )}
              </p>
            ) : null}
            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 text-sm lg:grid-cols-5">
              <div>
                <dt className="text-xs text-muted-foreground">{tr("Área divergente", "Diverging area")}</dt>
                <dd className="text-2xl font-bold text-primary" data-testid="pct-divergente">
                  {num(v.pct_divergente, 1)}%
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{tr("Área declarada", "Declared area")}</dt>
                <dd className="font-semibold">{num(v.area_declarada_ha)} ha</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{tr("Cultivo detectado", "Detected cultivation")}</dt>
                <dd className="font-semibold">{num(v.area_cultivada_ha)} ha</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{tr("Perda dentro da área", "Loss inside the area")}</dt>
                <dd className="font-semibold">{num(v.perda_dentro_ha)} ha</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{tr("Perda no entorno (500 m)", "Loss in surroundings (500 m)")}</dt>
                <dd className="font-semibold">{num(v.perda_entorno_ha)} ha</dd>
              </div>
            </dl>
            {v.poligono_declarado ? (
              <div className="mt-5">
                <MapaConformidade
                  declarado={v.poligono_declarado as unknown as Geo}
                  detectado={v.poligono_detectado as unknown as Geo | null}
                  perda={v.poligono_perda as unknown as Geo | null}
                />
              </div>
            ) : null}
            <h3 className="mt-6 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {tr("Explicação", "Explanation")}
            </h3>
            <p className="mt-2 text-sm leading-relaxed">{lang === "pt" ? v.explicacao_pt : v.explicacao_en}</p>
            {(v.motivos as Motivo[]).length ? (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
                {(v.motivos as Motivo[])
                  .filter((m) => m in MOTIVO_LABEL)
                  .map((m) => (
                    <li key={m}>{tr(MOTIVO_LABEL[m].pt, MOTIVO_LABEL[m].en)}</li>
                  ))}
              </ul>
            ) : null}
            <dl className="mt-5 grid gap-x-6 gap-y-3 border-t border-border pt-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">{tr("Imagens antes", "Imagery before")}</dt>
                <dd>{v.periodo_antes ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{tr("Imagens depois", "Imagery after")}</dt>
                <dd>{v.periodo_depois ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">PRODES (INPE)</dt>
                <dd>
                  {!prodes?.consultado
                    ? tr("Não consultado", "Not queried")
                    : prodes.sobrepoe
                      ? tr(`${prodes.poligonos} polígono(s) pós-2020 tocam a área`, `${prodes.poligonos} post-2020 polygon(s) touch the area`)
                      : prodes.sobrepoe === false
                        ? tr("Sem sobreposição pós-2020", "No post-2020 overlap")
                        : tr("Consulta incompleta", "Incomplete query")}
                </dd>
              </div>
            </dl>
          </section>
        )}

        {podeVer && historico.length > 1 ? (
          <section className="rounded-2xl border border-border bg-card p-4 shadow-card sm:p-6" aria-labelledby="hist-verif">
            <h2 id="hist-verif" className="text-lg font-semibold">
              {tr("Histórico de verificações", "Check history")}
            </h2>
            <ul className="mt-3 divide-y divide-border">
              {historico.map((h) => (
                <li key={h.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <SeloConformidade
                      selo={{ resultado: h.resultado === "inconclusivo" ? "atencao" : h.resultado, modo: h.modo as Modo }}
                    />
                    <span className="text-sm text-muted-foreground">
                      {formatarData(h.verificado_em, locale, true)} · {num(h.pct_divergente, 1)}%
                    </span>
                  </div>
                  <Button variant={h.id === id ? "default" : "outline"} size="sm" onClick={() => onSelecionar(h.id)}>
                    {h.id === id ? tr("Aberta", "Open") : tr("Ver", "View")}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </>
  );
}
