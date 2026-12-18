import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { tipoLabel } from "@/lib/documentos";

export function DocumentacaoBadge({
  faltantes,
  detalhe = false,
}: {
  faltantes: string[];
  detalhe?: boolean;
}) {
  const { tr } = useI18n();
  return (
    <div
      className={
        faltantes.length
          ? "rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning-ink"
          : "rounded-lg bg-leaf/10 px-3 py-2 text-xs text-primary"
      }
    >
      <p className="flex items-center gap-1.5 font-semibold">
        {faltantes.length ? (
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
        ) : (
          <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
        )}
        {faltantes.length
          ? tr("Documentação incompleta", "Incomplete documentation")
          : tr("Documentação completa", "Complete documentation")}
      </p>
      {detalhe && faltantes.length > 0 ? (
        <p className="mt-1">
          {tr("Falta regularizar:", "To complete:")}{" "}
          {faltantes.map((t) => tipoLabel(t, tr)).join(" · ")}
        </p>
      ) : null}
    </div>
  );
}
