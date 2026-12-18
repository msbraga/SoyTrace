import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, Leaf, MapPin, PackageX } from "lucide-react";
import { z } from "zod";

import { Aviso, Detalhe } from "@/components/conformidade/Detalhe";
import { SeloConformidade } from "@/components/conformidade/SeloConformidade";
import { RouteError } from "@/components/RouteError";
import { EmptyState, LoadingState, PageHeader } from "@/components/States";
import { Button } from "@/components/ui/button";
import { formatarData, useI18n } from "@/lib/i18n";
import { loteQuery, lotesQuery, verificacoesQuery } from "@/lib/queries";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/_authenticated/conformidade")({
  validateSearch: z.object({ lote: z.string().optional(), v: z.string().optional() }),
  loaderDeps: ({ search }) => ({ lote: search.lote }),
  loader: async ({ context, deps }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(lotesQuery),
      ...(deps.lote && UUID.test(deps.lote)
        ? [
            context.queryClient.ensureQueryData(loteQuery(deps.lote)),
            context.queryClient.ensureQueryData(verificacoesQuery(deps.lote)),
          ]
        : []),
    ]);
  },
  pendingComponent: () => <LoadingState linhas={4} />,
  errorComponent: RouteError,
  notFoundComponent: () => <Pagina />,
  head: () => ({
    meta: [
      { title: "Conformidade Ambiental — SoyTrace" },
      { name: "description", content: "Verificação de ausência de desmatamento após 31/12/2020 nos lotes aos quais você tem acesso." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Conformidade Ambiental — SoyTrace" },
      { property: "og:description", content: "Verificação de ausência de desmatamento após 31/12/2020 nos lotes aos quais você tem acesso." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Pagina,
});

function Pagina() {
  const { tr, locale } = useI18n();
  const { me } = Route.useRouteContext();
  const busca = Route.useSearch();
  const { data: lotes } = useSuspenseQuery(lotesQuery);
  const podeVer = me.role === "produtor" || me.role === "importador" || me.role === "admin";

  if (busca.lote && UUID.test(busca.lote))
    return (
      <DetalheLote
        loteId={busca.lote}
        selecionada={busca.v && UUID.test(busca.v) ? busca.v : undefined}
      />
    );
  if (busca.lote) return <NaoEncontrado />;

  return (
    <>
      <PageHeader
        titulo={tr("Conformidade Ambiental", "Environmental Compliance")}
        descricao={tr(
          "Verificação de ausência de desmatamento após 31/12/2020, a partir da Área declarada de cada lote.",
          "Check for absence of deforestation after 31 Dec 2020, based on each batch's Declared area.",
        )}
      />
      <div className="mb-5">
        <Aviso />
      </div>
      {!podeVer ? (
        <p className="mb-4 text-sm text-muted-foreground">
          {tr("Seu papel vê apenas o selo de conformidade de cada lote.", "Your role only sees each batch's compliance badge.")}
        </p>
      ) : null}
      {lotes.length === 0 ? (
        <EmptyState
          icon={Leaf}
          titulo={tr("Nenhum lote por aqui", "No batches here yet")}
          descricao={tr("Os selos de conformidade dos seus lotes aparecerão aqui.", "Compliance badges for your batches will appear here.")}
        >
          <Button asChild variant="outline">
            <Link to="/dashboard">{tr("Ver meus lotes", "View my batches")}</Link>
          </Button>
        </EmptyState>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {lotes.map((l) => {
            const corpo = (
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-base font-semibold text-primary">{l.codigo}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                    <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {l.talhoes?.fazendas?.nome ?? "—"} · {l.talhoes?.nome ?? "—"}
                    </span>
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <SeloConformidade selo={l.selo} />
                    {l.selo ? (
                      <span className="text-xs text-muted-foreground">{formatarData(l.selo.verificado_em, locale)}</span>
                    ) : null}
                  </div>
                </div>
                {podeVer ? <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" /> : null}
              </div>
            );
            const classe = "block rounded-2xl border border-border bg-card p-4 shadow-card";
            return (
              <li key={l.id}>
                {podeVer ? (
                  <Link
                    to="/conformidade"
                    search={{ lote: l.id }}
                    className={`${classe} transition-colors hover:border-leaf focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring`}
                  >
                    {corpo}
                  </Link>
                ) : (
                  <div className={classe}>{corpo}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function NaoEncontrado() {
  const { tr } = useI18n();
  return (
    <EmptyState
      icon={PackageX}
      titulo={tr("Lote não encontrado", "Batch not found")}
      descricao={tr("Este lote não existe ou você não está vinculado a ele.", "This batch doesn't exist or you are not linked to it.")}
    >
      <Button asChild variant="outline">
        <Link to="/conformidade">{tr("Ver todos os lotes", "View all batches")}</Link>
      </Button>
    </EmptyState>
  );
}

function DetalheLote({ loteId, selecionada }: { loteId: string; selecionada: string | undefined }) {
  const { me } = Route.useRouteContext();
  const navigate = Route.useNavigate();
  const { data: lote } = useSuspenseQuery(loteQuery(loteId));
  if (!lote) return <NaoEncontrado />;
  return (
    <Detalhe
      lote={lote}
      userId={me.userId}
      role={me.role}
      selecionada={selecionada}
      onSelecionar={(v) => {
        void navigate({ search: v ? { lote: lote.id, v } : { lote: lote.id } });
      }}
    />
  );
}
