import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { z } from "zod";

import { ListaDocumentos } from "@/components/documentos/ListaDocumentos";
import { RouteError } from "@/components/RouteError";
import { LoadingState, PageHeader } from "@/components/States";
import { documentosQuery, lotesQuery } from "@/lib/queries";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/documentos")({
  validateSearch: z.object({
    lote: z.string().optional(),
    tipo: z.string().optional(),
    status: z.string().optional(),
    de: z.string().optional(),
    ate: z.string().optional(),
    pagina: z.number().optional(),
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(documentosQuery(deps)),
      context.queryClient.ensureQueryData(lotesQuery),
    ]);
  },
  pendingComponent: () => <LoadingState linhas={4} />,
  errorComponent: RouteError,
  notFoundComponent: () => <Pagina />,
  head: () => ({
    meta: [
      { title: "Documentos — SoyTrace" },
      { name: "description", content: "Arquivos de cada lote, com versão e validade." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Documentos — SoyTrace" },
      { property: "og:description", content: "Arquivos de cada lote, com versão e validade." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Pagina,
});

function Pagina() {
  const { tr } = useI18n();
  const { me } = Route.useRouteContext();
  const filtros = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: lotes } = useSuspenseQuery(lotesQuery);
  return (
    <>
      <PageHeader
        titulo={tr("Documentos", "Documents")}
        descricao={tr(
          "Documentação privada dos lotes aos quais você tem acesso.",
          "Private documentation for the batches you can access.",
        )}
      />
      <ListaDocumentos
        filtros={filtros}
        mudarFiltros={(f) => {
          void navigate({ search: f });
        }}
        lotes={lotes}
        userId={me.userId}
        role={me.role}
      />
    </>
  );
}
