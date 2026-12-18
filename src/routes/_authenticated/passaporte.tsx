import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, MapPin, QrCode } from "lucide-react";

import { QrStatusBadge } from "@/components/Badges";
import { Aviso } from "@/components/conformidade/Detalhe";
import { SeloConformidade } from "@/components/conformidade/SeloConformidade";
import { RouteError } from "@/components/RouteError";
import { EmptyState, LoadingState, PageHeader } from "@/components/States";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { lotesQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/passaporte")({
  loader: ({ context }) => context.queryClient.ensureQueryData(lotesQuery),
  pendingComponent: () => <LoadingState linhas={4} />,
  errorComponent: RouteError,
  notFoundComponent: () => <Pagina />,
  head: () => ({
    meta: [
      { title: "Passaporte Digital — SoyTrace" },
      { name: "description", content: "QR único de cada lote, com o selo de conformidade ambiental." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Passaporte Digital — SoyTrace" },
      { property: "og:description", content: "QR único de cada lote, com o selo de conformidade ambiental." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Pagina,
});

function Pagina() {
  const { tr } = useI18n();
  const { data: lotes } = useSuspenseQuery(lotesQuery);
  return (
    <>
      <PageHeader
        titulo={tr("Passaporte Digital", "Digital Passport")}
        descricao={tr(
          "Situação do QR e selo de conformidade ambiental de cada lote. A página pública do QR chega na próxima fase.",
          "QR status and environmental compliance badge for each batch. The public QR page arrives in the next phase.",
        )}
      />
      <div className="mb-5">
        <Aviso />
      </div>
      {lotes.length === 0 ? (
        <EmptyState
          icon={QrCode}
          titulo={tr("Nenhum passaporte ainda", "No passports yet")}
          descricao={tr("Os passaportes digitais dos seus lotes aparecerão aqui.", "Digital passports for your batches will appear here.")}
        >
          <Button asChild variant="outline">
            <Link to="/dashboard">{tr("Ver meus lotes", "View my batches")}</Link>
          </Button>
        </EmptyState>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {lotes.map((l) => (
            <li key={l.id}>
              <Link
                to="/lotes/$loteId"
                params={{ loteId: l.id }}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-card transition-colors hover:border-leaf focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent text-leaf-ink">
                  <QrCode className="size-6" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="font-mono text-base font-semibold text-primary">{l.codigo}</p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                    <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {l.talhoes?.fazendas?.nome ?? "—"} · {l.talhoes?.nome ?? "—"}
                    </span>
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <QrStatusBadge status={l.qr_status} />
                    <SeloConformidade selo={l.selo} />
                  </div>
                </div>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
