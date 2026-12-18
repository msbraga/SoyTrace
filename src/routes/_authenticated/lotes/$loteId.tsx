import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, Loader2, PackageX, Plus, Users } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { DocumentacaoBadge } from "@/components/documentos/DocumentacaoBadge";
import { SeloConformidade } from "@/components/conformidade/SeloConformidade";
import { ListaDocumentos } from "@/components/documentos/ListaDocumentos";
import { Auditoria } from "@/components/documentos/Auditoria";

import { LoteStatusBadge, QrStatusBadge, RoleBadge } from "@/components/Badges";
import {
  identificadorValido,
  novoVinculo,
  VinculoCampos,
  type VinculoForm,
} from "@/components/lotes/VinculoCampos";
import { RouteError } from "@/components/RouteError";
import { EmptyState, LoadingState } from "@/components/States";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { mensagemErro } from "@/lib/errors";
import { formatarData, formatarToneladas, useI18n } from "@/lib/i18n";
import {
  ETAPA_PADRAO,
  LOTE_STATUS_LABEL,
  type PapelVinculo,
} from "@/lib/labels";
import {
  eventosQuery,
  loteQuery,
  participantesQuery,
  documentosQuery,
  auditoriaQuery,
} from "@/lib/queries";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function NaoEncontrado() {
  const { tr } = useI18n();
  return (
    <EmptyState
      icon={PackageX}
      titulo={tr("Lote não encontrado", "Batch not found")}
      descricao={tr(
        "Este lote não existe ou você não está vinculado a ele.",
        "This batch doesn't exist or you are not linked to it.",
      )}
    >
      <Button asChild variant="outline">
        <Link to="/dashboard">{tr("Voltar para lotes", "Back to batches")}</Link>
      </Button>
    </EmptyState>
  );
}

export const Route = createFileRoute("/_authenticated/lotes/$loteId")({
  validateSearch: z.object({
    aba: z.string().optional(),
    tipo: z.string().optional(),
    status: z.string().optional(),
    de: z.string().optional(),
    ate: z.string().optional(),
    pagina: z.number().optional(),
  }),
  loaderDeps: ({ search }) => search,
  head: () => ({
    meta: [
      { title: "Lote — SoyTrace" },
      {
        name: "description",
        content: "Detalhes, participantes e histórico de um lote de soja no SoyTrace.",
      },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Lote — SoyTrace" },
      {
        property: "og:description",
        content: "Detalhes, participantes e histórico de um lote de soja no SoyTrace.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context, params, deps }) => {
    if (!UUID.test(params.loteId)) throw notFound();
    const lote = await context.queryClient.ensureQueryData(loteQuery(params.loteId));
    if (!lote) throw notFound();
    await Promise.all([
      context.queryClient.ensureQueryData(participantesQuery(params.loteId)),
      context.queryClient.ensureQueryData(eventosQuery(params.loteId)),
      context.queryClient.ensureQueryData(documentosQuery({ ...deps, lote: params.loteId })),
      context.queryClient.ensureQueryData(auditoriaQuery(params.loteId, deps.pagina ?? 1)),
    ]);
  },
  pendingComponent: () => <LoadingState linhas={3} />,
  errorComponent: RouteError,
  notFoundComponent: NaoEncontrado,
  component: LoteDetalhe,
});

function LoteDetalhe() {
  const { loteId } = Route.useParams();
  const filtros = Route.useSearch();
  const navigate = Route.useNavigate();
  const { me } = Route.useRouteContext();
  const { tr, locale, lang } = useI18n();
  const queryClient = useQueryClient();
  const { data: lote } = useSuspenseQuery(loteQuery(loteId));
  const { data: participantes } = useSuspenseQuery(participantesQuery(loteId));
  const { data: eventos } = useSuspenseQuery(eventosQuery(loteId));
  const [novo, setNovo] = useState<VinculoForm>(() => novoVinculo());
  const [erroNovo, setErroNovo] = useState<string | undefined>(undefined);

  const atualizar = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["lote", loteId] }),
      queryClient.invalidateQueries({ queryKey: ["lotes"] }),
    ]);

  const adicionar = useMutation({
    mutationFn: async (v: VinculoForm) => {
      const { error } = await supabase.rpc("adicionar_vinculo", {
        _lote_id: loteId,
        _identificador: v.identificador.trim(),
        _papel: v.papel,
        _etapa:
          v.etapa.trim() || (lang === "pt" ? ETAPA_PADRAO[v.papel].pt : ETAPA_PADRAO[v.papel].en),
      });
      if (error) throw error;
      return v.papel;
    },
    onSuccess: async (papel: PapelVinculo) => {
      toast.success(
        papel === "importador"
          ? tr(
              "Convite enviado. O importador precisa aceitar.",
              "Invitation sent. The importer must accept.",
            )
          : tr("Vínculo adicionado.", "Link added."),
      );
      setNovo(novoVinculo());
      await atualizar();
    },
    onError: (e) => setErroNovo(mensagemErro(e, tr)),
  });

  const encerrar = useMutation({
    mutationFn: async (vinculoId: string) => {
      const { error } = await supabase.rpc("encerrar_vinculo", { _vinculo_id: vinculoId });
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success(
        tr("Vínculo encerrado. O acesso foi removido.", "Link ended. Access was removed."),
      );
      await atualizar();
    },
    onError: (e) => toast.error(mensagemErro(e, tr)),
  });

  if (!lote) return <NaoEncontrado />;

  const ehDono = lote.produtor_id === me.userId;
  const fazenda = lote.talhoes?.fazendas;

  function enviarVinculo(e: FormEvent) {
    e.preventDefault();
    if (!identificadorValido(novo.identificador)) {
      setErroNovo(tr("Informe um e-mail ou CNPJ válido.", "Enter a valid email or tax ID."));
      return;
    }
    setErroNovo(undefined);
    adicionar.mutate(novo);
  }

  return (
    <>
      <Link
        to="/dashboard"
        className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {tr("Voltar para lotes", "Back to batches")}
      </Link>

      <section className="rounded-2xl border border-border bg-card p-4 shadow-card sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {tr("Lote", "Batch")}
            </p>
            <h1 className="font-mono text-2xl font-semibold text-primary sm:text-3xl">
              {lote.codigo}
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <LoteStatusBadge status={lote.status_atual} />
            <QrStatusBadge status={lote.qr_status} />
            <Link
              to="/conformidade"
              search={{ lote: lote.id }}
              className="rounded-full focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={tr("Abrir conformidade ambiental do lote", "Open batch environmental compliance")}
            >
              <SeloConformidade selo={lote.selo} />
            </Link>
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 text-sm lg:grid-cols-4">
          <div>
            <dt className="text-xs text-muted-foreground">{tr("Safra", "Crop year")}</dt>
            <dd className="font-semibold">{lote.safra}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{tr("Volume", "Volume")}</dt>
            <dd className="font-semibold">{formatarToneladas(Number(lote.volume_t), locale)}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">{tr("Fazenda", "Farm")}</dt>
            <dd className="truncate font-semibold">{fazenda?.nome ?? "—"}</dd>
            {fazenda?.municipio ? (
              <dd className="truncate text-xs text-muted-foreground">
                {fazenda.municipio}
                {fazenda.uf ? `/${fazenda.uf}` : ""}
              </dd>
            ) : null}
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">{tr("Talhão", "Plot")}</dt>
            <dd className="truncate font-semibold">{lote.talhoes?.nome ?? "—"}</dd>
            {lote.talhoes?.area_ha ? (
              <dd className="text-xs text-muted-foreground">
                {new Intl.NumberFormat(locale).format(Number(lote.talhoes.area_ha))} ha
              </dd>
            ) : null}
          </div>
          <div className="col-span-2 min-w-0 lg:col-span-3">
            <dt className="text-xs text-muted-foreground">{tr("Número do CAR", "CAR number")}</dt>
            <dd className="break-all font-mono text-[13px]">{fazenda?.numero_car ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{tr("Criado em", "Created on")}</dt>
            <dd className="font-semibold">{formatarData(lote.created_at, locale)}</dd>
          </div>
        </dl>

        <div className="mt-5 border-t border-border pt-4">
          <DocumentacaoBadge faltantes={lote.faltantes} detalhe />
          <p className="mt-2 text-xs text-muted-foreground">
            {tr(
              "O QR ativa com os três documentos obrigatórios válidos e volta a rascunho se faltar algum ou vencer.",
              "The QR activates when all three required documents are valid and returns to draft if one is missing or expires.",
            )}
          </p>
        </div>
      </section>

      <nav className="my-4 flex gap-2" aria-label={tr("Abas do lote", "Batch tabs")}>
        {[
          ["detalhes", tr("Detalhes", "Details")],
          ["documentos", tr("Documentos", "Documents")],
          ["auditoria", tr("Auditoria", "Audit")],
        ].map(([aba, label]) => (
          <Button
            key={aba}
            variant={(filtros.aba ?? "detalhes") === aba ? "default" : "outline"}
            onClick={() => {
              void navigate({ search: { aba: aba!, pagina: 1 } });
            }}
          >
            {label}
          </Button>
        ))}
      </nav>
      {filtros.aba === "documentos" ? (
        <ListaDocumentos
          filtros={{ ...filtros, lote: loteId }}
          mudarFiltros={(f) => {
            const { lote: _, ...rest } = f;
            void navigate({ search: { ...rest, aba: "documentos" } });
          }}
          lotes={[lote]}
          userId={me.userId}
          role={me.role}
          fixo
        />
      ) : filtros.aba === "auditoria" ? (
        <Auditoria
          loteId={loteId}
          pagina={filtros.pagina ?? 1}
          onPagina={(pagina) => {
            void navigate({ search: { ...filtros, pagina } });
          }}
        />
      ) : (
        <>
          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <section
              className="rounded-2xl border border-border bg-card p-4 shadow-card sm:p-6"
              aria-labelledby="participantes"
            >
              <h2 id="participantes" className="flex items-center gap-2 text-lg font-semibold">
                <Users className="size-5 text-primary" aria-hidden="true" />
                {tr("Participantes", "Participants")}
              </h2>
              <ul className="mt-4 divide-y divide-border">
                {participantes.map((p) => {
                  const vinculoId = p.vinculo_id as string | null;
                  const encerrado = p.status === "encerrado";
                  return (
                    <li
                      key={vinculoId ?? `produtor-${p.user_id}`}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3"
                    >
                      <div className={encerrado ? "min-w-0 opacity-60" : "min-w-0"}>
                        <div className="flex flex-wrap items-center gap-2">
                          <RoleBadge role={p.papel} />
                          {p.aceite === "pendente" && !encerrado ? (
                            <span className="rounded-full bg-gold/20 px-2 py-0.5 text-xs font-semibold text-warning-ink">
                              {tr("Aguardando aceite", "Awaiting acceptance")}
                            </span>
                          ) : null}
                          {encerrado ? (
                            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
                              {p.aceite === "recusado"
                                ? tr("Recusado", "Declined")
                                : tr("Encerrado", "Ended")}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 truncate font-semibold">{p.empresa || p.nome}</p>
                        <p className="truncate text-sm text-muted-foreground">
                          {p.nome}
                          {p.etapa && p.papel !== "produtor" ? ` · ${p.etapa}` : ""}
                        </p>
                      </div>
                      {ehDono && vinculoId && !encerrado ? (
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="outline" size="sm" disabled={encerrar.isPending}>
                              {tr("Encerrar", "End")}
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>
                                {tr(
                                  `Encerrar o vínculo de ${p.empresa || p.nome}?`,
                                  `End the link with ${p.empresa || p.nome}?`,
                                )}
                              </AlertDialogTitle>
                              <AlertDialogDescription>
                                {tr(
                                  "O acesso a este lote é removido na hora. O histórico e o registro de auditoria são mantidos.",
                                  "Access to this batch is removed immediately. History and the audit log are kept.",
                                )}
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>{tr("Cancelar", "Cancel")}</AlertDialogCancel>
                              <AlertDialogAction onClick={() => encerrar.mutate(vinculoId)}>
                                {tr("Encerrar vínculo", "End link")}
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      ) : null}
                    </li>
                  );
                })}
              </ul>

              {ehDono ? (
                <form
                  onSubmit={enviarVinculo}
                  className="mt-4 rounded-xl border border-border bg-background p-3"
                  noValidate
                >
                  <p className="mb-3 text-sm font-semibold">
                    {tr("Adicionar vínculo", "Add link")}
                  </p>
                  <VinculoCampos valor={novo} onChange={setNovo} erro={erroNovo} />
                  <Button type="submit" className="mt-3" disabled={adicionar.isPending}>
                    {adicionar.isPending ? (
                      <Loader2 className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Plus aria-hidden="true" />
                    )}
                    {tr("Vincular", "Link")}
                  </Button>
                </form>
              ) : null}
            </section>

            <section
              className="rounded-2xl border border-border bg-card p-4 shadow-card sm:p-6"
              aria-labelledby="historico"
            >
              <h2 id="historico" className="text-lg font-semibold">
                {tr("Histórico", "History")}
              </h2>
              {eventos.length === 0 ? (
                <p className="mt-4 text-sm text-muted-foreground">
                  {tr("Nenhum evento registrado ainda.", "No events recorded yet.")}
                </p>
              ) : (
                <ol className="mt-4 space-y-4 border-l-2 border-border pl-4">
                  {eventos.map((ev, i) => (
                    <li key={ev.id} className="relative">
                      <span
                        className={`absolute -left-[1.4rem] top-1 size-3 rounded-full border-2 border-card ${i === 0 ? "bg-gold" : "bg-leaf"}`}
                        aria-hidden="true"
                      />
                      <p className="font-semibold">
                        {tr(
                          LOTE_STATUS_LABEL[ev.tipo_status].pt,
                          LOTE_STATUS_LABEL[ev.tipo_status].en,
                        )}
                      </p>
                      {ev.local_descricao ? (
                        <p className="text-sm text-muted-foreground">{ev.local_descricao}</p>
                      ) : null}
                      <p className="text-xs text-muted-foreground">
                        {formatarData(ev.ocorrido_em, locale, true)}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}
