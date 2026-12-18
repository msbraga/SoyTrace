import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, Inbox, Loader2, MapPin, Package, Plus, UserCheck } from "lucide-react";
import { toast } from "sonner";

import { LoteStatusBadge, QrStatusBadge } from "@/components/Badges";
import { DocumentacaoBadge } from "@/components/documentos/DocumentacaoBadge";
import { SeloConformidade } from "@/components/conformidade/SeloConformidade";
import { RouteError } from "@/components/RouteError";
import { EmptyState, LoadingState, PageHeader } from "@/components/States";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { mensagemErro } from "@/lib/errors";
import { formatarToneladas, useI18n } from "@/lib/i18n";
import { ROLE_LABEL, type AppRole } from "@/lib/labels";
import { convitesQuery, LIMITE_LOTES, lotesQuery, meusVinculosQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Meus lotes — SoyTrace" },
      {
        name: "description",
        content: "Lista dos lotes de soja aos quais você está vinculado no SoyTrace.",
      },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Meus lotes — SoyTrace" },
      {
        property: "og:description",
        content: "Lista dos lotes de soja aos quais você está vinculado no SoyTrace.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(lotesQuery),
      context.queryClient.ensureQueryData(meusVinculosQuery(context.me.userId)),
      context.queryClient.ensureQueryData(convitesQuery),
    ]);
  },
  pendingComponent: () => <LoadingState linhas={4} />,
  errorComponent: RouteError,
  component: Dashboard,
});

function Dashboard() {
  const { me } = Route.useRouteContext();
  const { tr, locale } = useI18n();
  const queryClient = useQueryClient();
  const { data: lotes } = useSuspenseQuery(lotesQuery);
  const { data: vinculos } = useSuspenseQuery(meusVinculosQuery(me.userId));
  const { data: convites } = useSuspenseQuery(convitesQuery);

  const responder = useMutation({
    mutationFn: async (v: { vinculoId: string; aceitar: boolean }) => {
      const { error } = await supabase.rpc("responder_convite", {
        _vinculo_id: v.vinculoId,
        _aceitar: v.aceitar,
      });
      if (error) throw error;
      return v.aceitar;
    },
    onSuccess: async (aceitou) => {
      toast.success(
        aceitou
          ? tr(
              "Lote aceito. Ele já aparece na sua lista.",
              "Batch accepted. It now shows in your list.",
            )
          : tr("Convite recusado.", "Invitation declined."),
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["convites"] }),
        queryClient.invalidateQueries({ queryKey: ["lotes"] }),
        queryClient.invalidateQueries({ queryKey: ["meus-vinculos"] }),
      ]);
    },
    onError: (e) => toast.error(mensagemErro(e, tr)),
  });

  const papelNoLote = (loteId: string, produtorId: string): AppRole | null => {
    if (produtorId === me.userId) return "produtor";
    return vinculos.find((v) => v.lote_id === loteId && v.aceite === "aceito")?.papel ?? null;
  };

  const primeiroNome = (me.profile?.nome ?? "").trim().split(/\s+/)[0] ?? "";
  const ehProdutor = me.role === "produtor";
  const ehAdmin = me.role === "admin";

  const vazio: Record<AppRole, { pt: string; en: string }> = {
    produtor: {
      pt: "Crie seu primeiro lote a partir de um talhão e vincule quem vai transportar, armazenar e comprar.",
      en: "Create your first batch from a plot and link who will haul, store and buy it.",
    },
    transportador: {
      pt: "Quando um produtor designar uma carga para você, ela aparece aqui.",
      en: "When a producer assigns cargo to you, it shows up here.",
    },
    armazem: {
      pt: "Quando um produtor designar um lote para o seu armazém, ele aparece aqui.",
      en: "When a producer assigns a batch to your warehouse, it shows up here.",
    },
    importador: {
      pt: "Os lotes que você aceitar comprar aparecem aqui.",
      en: "Batches you accept to buy show up here.",
    },
    admin: {
      pt: "Ainda não há lotes cadastrados na plataforma.",
      en: "There are no batches on the platform yet.",
    },
  };
  const textoVazio = me.role
    ? vazio[me.role]
    : {
        pt: "Sua conta ainda não tem um papel definido. Fale com um administrador.",
        en: "Your account has no role yet. Contact an administrator.",
      };

  return (
    <>
      <PageHeader
        titulo={
          primeiroNome
            ? tr(`Olá, ${primeiroNome}`, `Hello, ${primeiroNome}`)
            : tr("Meus lotes", "My batches")
        }
        descricao={
          ehAdmin
            ? tr("Todos os lotes da plataforma.", "Every batch on the platform.")
            : tr(
                "Você vê apenas os lotes aos quais está vinculado.",
                "You only see the batches you are linked to.",
              )
        }
        acao={
          ehProdutor ? (
            <Button asChild variant="cta" size="lg" className="w-full sm:w-auto">
              <Link to="/lotes/novo">
                <Plus aria-hidden="true" />
                {tr("Novo lote", "New batch")}
              </Link>
            </Button>
          ) : ehAdmin ? (
            <Button asChild variant="outline">
              <Link to="/admin/contas">
                <UserCheck aria-hidden="true" />
                {tr("Aprovar contas", "Approve accounts")}
              </Link>
            </Button>
          ) : undefined
        }
      />

      {convites.length > 0 ? (
        <section className="mb-8" aria-labelledby="convites-titulo">
          <h2
            id="convites-titulo"
            className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-warning-ink"
          >
            <Inbox className="size-4" aria-hidden="true" />
            {tr("Convites aguardando seu aceite", "Invitations awaiting your acceptance")}
          </h2>
          <ul className="space-y-3">
            {convites.map((c) => (
              <li
                key={c.vinculo_id}
                className="rounded-2xl border border-gold/50 bg-card p-4 shadow-card"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-semibold text-primary">{c.codigo}</p>
                    <p className="mt-0.5 truncate font-semibold">
                      {c.produtor_empresa || c.produtor_nome}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {tr("Safra", "Crop year")} {c.safra} ·{" "}
                      {formatarToneladas(Number(c.volume_t), locale)}
                      {c.etapa ? ` · ${c.etapa}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button
                      variant="outline"
                      disabled={responder.isPending}
                      onClick={() => responder.mutate({ vinculoId: c.vinculo_id, aceitar: false })}
                    >
                      {tr("Recusar", "Decline")}
                    </Button>
                    <Button
                      variant="cta"
                      disabled={responder.isPending}
                      onClick={() => responder.mutate({ vinculoId: c.vinculo_id, aceitar: true })}
                    >
                      {responder.isPending ? (
                        <Loader2 className="animate-spin" aria-hidden="true" />
                      ) : null}
                      {tr("Aceitar lote", "Accept batch")}
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {lotes.length === 0 ? (
        <EmptyState
          icon={Package}
          titulo={tr("Nenhum lote por aqui", "No batches here yet")}
          descricao={tr(textoVazio.pt, textoVazio.en)}
        >
          {ehProdutor ? (
            <Button asChild variant="cta">
              <Link to="/lotes/novo">
                <Plus aria-hidden="true" />
                {tr("Criar primeiro lote", "Create first batch")}
              </Link>
            </Button>
          ) : null}
        </EmptyState>
      ) : (
        <>
          <ul className="grid gap-3 md:grid-cols-2">
            {lotes.map((l) => {
              const papel = papelNoLote(l.id, l.produtor_id);
              const fazenda = l.talhoes?.fazendas;
              return (
                <li key={l.id}>
                  <Link
                    to="/lotes/$loteId"
                    params={{ loteId: l.id }}
                    className="group block rounded-2xl border border-border bg-card p-4 shadow-card transition-colors hover:border-leaf focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-base font-semibold text-primary">{l.codigo}</p>
                        <p className="mt-1 flex items-center gap-1.5 truncate text-sm text-muted-foreground">
                          <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            {fazenda?.nome ?? "—"} · {l.talhoes?.nome ?? "—"}
                          </span>
                        </p>
                      </div>
                      <ChevronRight
                        className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </div>
                    <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <dt className="text-xs text-muted-foreground">
                          {tr("Safra", "Crop year")}
                        </dt>
                        <dd className="font-semibold">{l.safra}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">{tr("Volume", "Volume")}</dt>
                        <dd className="font-semibold">
                          {formatarToneladas(Number(l.volume_t), locale)}
                        </dd>
                      </div>
                    </dl>
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <LoteStatusBadge status={l.status_atual} />
                      <QrStatusBadge status={l.qr_status} />
                      <SeloConformidade selo={l.selo} />
                      {papel ? (
                        <span className="ml-auto text-xs text-muted-foreground">
                          {tr("Você:", "You:")}{" "}
                          <span className="font-semibold text-foreground">
                            {tr(ROLE_LABEL[papel].pt, ROLE_LABEL[papel].en)}
                          </span>
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-3">
                      <DocumentacaoBadge faltantes={l.faltantes} />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
          {lotes.length >= LIMITE_LOTES ? (
            <p className="mt-4 text-center text-xs text-muted-foreground">
              {tr(
                `Mostrando os ${LIMITE_LOTES} lotes mais recentes.`,
                `Showing the ${LIMITE_LOTES} most recent batches.`,
              )}
            </p>
          ) : null}
        </>
      )}
    </>
  );
}
