import { useI18n } from "@/lib/i18n";
import {
  ACCOUNT_STATUS_LABEL,
  LOTE_STATUS_LABEL,
  QR_STATUS_LABEL,
  ROLE_LABEL,
  type AccountStatus,
  type AppRole,
  type LoteStatus,
  type QrStatus,
} from "@/lib/labels";
import { cn } from "@/lib/utils";

const base = "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap";

export function RoleBadge({ role, className }: { role: AppRole; className?: string }) {
  const { tr } = useI18n();
  const l = ROLE_LABEL[role];
  return <span className={cn(base, "bg-primary text-primary-foreground", className)}>{tr(l.pt, l.en)}</span>;
}

export function LoteStatusBadge({ status }: { status: LoteStatus }) {
  const { tr } = useI18n();
  const l = LOTE_STATUS_LABEL[status];
  const cor =
    status === "em_transporte"
      ? "bg-warning-soft text-warning-ink"
      : status === "entregue"
        ? "bg-success-soft text-success-ink"
        : "bg-pending-soft text-pending-ink";
  return (
    <span className={cn(base, cor)}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {tr(l.pt, l.en)}
    </span>
  );
}

export function QrStatusBadge({ status }: { status: QrStatus }) {
  const { tr } = useI18n();
  const l = QR_STATUS_LABEL[status];
  const cor = status === "ativo" ? "border-success text-success-ink" : "border-border text-pending-ink";
  return <span className={cn(base, "border bg-transparent", cor)}>{tr(l.pt, l.en)}</span>;
}

export function AccountStatusBadge({ status }: { status: AccountStatus }) {
  const { tr } = useI18n();
  const l = ACCOUNT_STATUS_LABEL[status];
  const cor =
    status === "aprovado"
      ? "bg-success-soft text-success-ink"
      : status === "pendente"
        ? "bg-pending-soft text-pending-ink"
        : "bg-danger-soft text-danger";
  return <span className={cn(base, cor)}>{tr(l.pt, l.en)}</span>;
}
