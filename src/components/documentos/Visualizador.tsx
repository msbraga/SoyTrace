import { lazy, Suspense, useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n";
const Pdf = lazy(() => import("./PdfVisualizador"));

export type ArquivoAberto = { nome: string; mime: string; blob: Blob; area: number | null };
export function Visualizador({
  arquivo,
  fechar,
}: {
  arquivo: ArquivoAberto | null;
  fechar: () => void;
}) {
  const { tr, locale } = useI18n();
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!arquivo) return;
    const u = URL.createObjectURL(arquivo.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [arquivo]);
  return (
    <Dialog
      open={!!arquivo}
      onOpenChange={(aberto) => {
        if (!aberto) fechar();
      }}
    >
      <DialogContent className="max-h-[90dvh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="break-all pr-6">{arquivo?.nome}</DialogTitle>
          <DialogDescription>
            {tr("Visualização do documento", "Document preview")}
          </DialogDescription>
        </DialogHeader>
        {arquivo ? (
          arquivo.mime === "application/pdf" ? (
            <Suspense fallback={<p role="status">{tr("Carregando PDF…", "Loading PDF…")}</p>}>
              <Pdf blob={arquivo.blob} />
            </Suspense>
          ) : arquivo.mime.startsWith("image/") ? (
            <img
              src={url}
              alt={arquivo.nome}
              className="mx-auto max-h-[65dvh] max-w-full object-contain"
            />
          ) : (
            <div className="rounded-xl border border-border bg-background p-5">
              <h3 className="font-semibold">
                {tr("Arquivo geoespacial validado", "Validated geospatial file")}
              </h3>
              <p className="mt-2 text-sm">
                {tr("Área calculada:", "Calculated area:")}{" "}
                {new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(
                  arquivo.area ?? 0,
                )}{" "}
                ha
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                {tr(
                  "Polígono válido, dentro do contorno simplificado do Brasil. A conferência territorial não substitui a validação oficial do CAR.",
                  "Valid polygon within Brazil's simplified boundary. Territorial checks do not replace official CAR validation.",
                )}
              </p>
            </div>
          )
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
