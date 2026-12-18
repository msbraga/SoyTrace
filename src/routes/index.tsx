import { createFileRoute, Link } from "@tanstack/react-router";
import { FileCheck2, Leaf, QrCode, Ship, Sprout, Truck, Warehouse, ShieldCheck, ArrowRight } from "lucide-react";

import { LanguageToggle } from "@/components/LanguageToggle";
import { Arcos } from "@/components/Arcos";
import { Logo } from "@/components/Logo";
import { Rodape } from "@/components/Rodape";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

const DESCRICAO =
  "Rastreabilidade e conformidade ambiental para a cadeia logística da soja: produtor, transportador, armazém e importador no mesmo lote.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SoyTrace — Rastreabilidade e conformidade da soja" },
      { name: "description", content: DESCRICAO },
      { property: "og:title", content: "SoyTrace — Rastreabilidade e conformidade da soja" },
      { property: "og:description", content: DESCRICAO },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const { tr } = useI18n();
  const etapas = [
    { icon: Sprout, titulo: tr("Produtor", "Producer"), texto: tr("Cria o lote a partir do talhão e do CAR.", "Creates the batch from the plot and its CAR record.") },
    { icon: Truck, titulo: tr("Transportador", "Carrier"), texto: tr("Vê só as cargas que foi designado a levar.", "Sees only the cargo it was assigned to haul.") },
    { icon: Warehouse, titulo: tr("Armazém", "Warehouse"), texto: tr("Recebe os lotes designados e registra a guarda.", "Receives assigned batches and records storage.") },
    { icon: Ship, titulo: tr("Importador", "Importer"), texto: tr("Aceita o lote e confere a origem antes de comprar.", "Accepts the batch and checks its origin before buying.") },
  ];
  const pilares = [
    { icon: Leaf, titulo: tr("Conformidade Ambiental", "Environmental Compliance"), texto: tr("Polígono do talhão, CAR e verificação de desmatamento ligados a cada lote.", "Plot polygon, CAR record and deforestation checks tied to every batch.") },
    { icon: FileCheck2, titulo: tr("Documentos", "Documents"), texto: tr("Versões, validade e histórico de quem enviou cada arquivo.", "Versions, expiry dates and a record of who uploaded each file.") },
    { icon: QrCode, titulo: tr("Passaporte Digital", "Digital Passport"), texto: tr("Um QR único por lote, impossível de adivinhar.", "One unique, unguessable QR code per batch.") },
  ];

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <Arcos className="absolute -right-32 top-24 hidden size-[30rem] opacity-[0.1] lg:block" />
      <header className="relative mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Link to="/dashboard" aria-label="SoyTrace" className="shrink-0 rounded-lg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
          <Logo prioridade className="h-11 sm:h-14" />
        </Link>
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <Button asChild variant="outline" size="sm">
            <Link to="/auth">{tr("Entrar", "Sign in")}</Link>
          </Button>
        </div>
      </header>

      <main className="relative">
        <section className="mx-auto grid w-full max-w-6xl gap-10 px-4 pb-14 pt-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-center lg:pt-16">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-primary">
              <ShieldCheck className="size-3.5 text-leaf" aria-hidden="true" />
              {tr("Pronto para exigências de origem livre de desmatamento", "Built for deforestation-free sourcing rules")}
            </p>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] text-primary sm:text-5xl lg:text-6xl">
              {tr("Cada lote de soja, rastreado da fazenda ao porto.", "Every soy batch, traced from farm to port.")}
            </h1>
            <p className="tagline mt-4 text-sm uppercase text-leaf-ink">{tr("Rastreabilidade que gera confiança", "Traceability that builds trust")}</p>
            <p className="mt-4 max-w-xl text-base text-muted-foreground sm:text-lg">
              {tr(
                "O SoyTrace reúne produtor, transportador, armazém e importador em torno do mesmo lote. Cada participante enxerga apenas os lotes aos quais está vinculado.",
                "SoyTrace brings producer, carrier, warehouse and importer together around the same batch. Each participant sees only the batches they are linked to.",
              )}
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg">
                <Link to="/cadastro">
                  {tr("Criar conta", "Create account")}
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link to="/auth">{tr("Já tenho conta", "I already have an account")}</Link>
              </Button>
            </div>
          </div>

          <ol className="relative space-y-3" aria-label={tr("Etapas da cadeia", "Chain steps")}>
            <span className="absolute bottom-8 left-[1.6rem] top-8 w-0.5 bg-border" aria-hidden="true" />
            {etapas.map((e, i) => (
              <li key={e.titulo} className="relative flex items-center gap-4 rounded-2xl border border-border bg-card p-4 shadow-card">
                <span className={`relative z-10 flex size-11 shrink-0 items-center justify-center rounded-full ${i === 3 ? "bg-gold text-gold-foreground" : "bg-primary text-primary-foreground"}`}>
                  <e.icon className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="font-semibold">{e.titulo}</p>
                  <p className="text-sm text-muted-foreground">{e.texto}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="border-t border-border bg-secondary">
          <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-12 md:grid-cols-3">
            {pilares.map((p) => (
              <div key={p.titulo}>
                <span className="flex size-11 items-center justify-center rounded-xl bg-card text-leaf-ink shadow-card">
                  <p.icon className="size-5" aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-lg font-semibold">{p.titulo}</h2>
                <p className="mt-1.5 text-sm text-muted-foreground">{p.texto}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <Rodape />
    </div>
  );
}
