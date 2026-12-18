import { AlertTriangle, CircleDashed, ShieldCheck, ShieldX } from "lucide-react";

import { RESULTADO_LABEL, type Modo, type Resultado, type Selo } from "@/lib/conformidade";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const COR: Record<Resultado, string> = {
  conforme: "bg-success-soft text-success-ink",
  atencao: "bg-warning-soft text-warning-ink",
  nao_conforme: "bg-danger-soft text-danger",
};
const ICONE = { conforme: ShieldCheck, atencao: AlertTriangle, nao_conforme: ShieldX };

export function SeloConformidade({
  selo,
  grande = false,
  className,
}: {
  selo: { resultado: Resultado; modo: Modo; atual?: boolean } | Selo;
  grande?: boolean;
  className?: string;
}) {
  const { tr } = useI18n();
  const base = cn(
    "inline-flex items-center gap-1.5 rounded-full font-semibold whitespace-nowrap",
    grande ? "px-3.5 py-1.5 text-sm" : "px-2.5 py-0.5 text-xs",
    className,
  );
  if (!selo)
    return (
      <span className={cn(base, "bg-pending-soft text-pending-ink")} data-testid="selo-conformidade">
        <CircleDashed className={grande ? "size-4" : "size-3.5"} aria-hidden="true" />
        {tr("Conformidade não verificada", "Compliance not checked")}
      </span>
    );
  const Icone = ICONE[selo.resultado];
  const l = RESULTADO_LABEL[selo.resultado];
  return (
    <span className={cn(base, COR[selo.resultado])} data-testid="selo-conformidade">
      <Icone className={grande ? "size-4" : "size-3.5"} aria-hidden="true" />
      {tr(l.pt, l.en)}
      {selo.modo === "demonstracao" ? (
        <span className="font-normal">· {tr("demonstração", "demo")}</span>
      ) : null}
      {selo.atual === false ? (
        <span className="font-normal">· {tr("desatualizado", "outdated")}</span>
      ) : null}
    </span>
  );
}
