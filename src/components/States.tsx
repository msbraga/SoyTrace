import { AlertTriangle, Loader2, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { Arcos } from "@/components/Arcos";
import { LogoMark } from "@/components/Logo";
import { cn } from "@/lib/utils";

export function LoadingState({ linhas = 3, className }: { linhas?: number; className?: string }) {
  const { tr } = useI18n();
  return (
    <div role="status" aria-live="polite" className={cn("space-y-3", className)}>
      <span className="sr-only">{tr("Carregando…", "Loading…")}</span>
      {Array.from({ length: linhas }).map((_, i) => (
        <Skeleton key={i} className="h-24 w-full rounded-xl bg-secondary" />
      ))}
    </div>
  );
}

export function FullPageLoading() {
  const { tr } = useI18n();
  return (
    <div role="status" className="flex min-h-screen flex-col items-center justify-center gap-5 bg-background px-6 text-muted-foreground">
      <LogoMark alt="" className="size-24 motion-safe:animate-pulse" />
      <span className="tagline flex items-center gap-2 text-sm">
        <Loader2 className="size-4 animate-spin text-leaf" aria-hidden="true" />
        {tr("Carregando…", "Loading…")}
      </span>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  titulo,
  descricao,
  children,
  className,
}: {
  icon: LucideIcon;
  titulo: string;
  descricao?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center rounded-2xl border border-dashed border-border bg-secondary/50 px-6 py-12 text-center",
        className,
      )}
    >
      <span className="relative flex size-24 items-center justify-center">
        <Arcos className="absolute inset-0 size-full opacity-40" />
        <span className="flex size-12 items-center justify-center rounded-full bg-accent text-leaf-ink">
          <Icon className="size-6" aria-hidden="true" />
        </span>
      </span>
      <h2 className="mt-4 text-lg font-semibold">{titulo}</h2>
      {descricao ? <p className="mt-1.5 max-w-md text-sm text-muted-foreground">{descricao}</p> : null}
      {children ? <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div> : null}
    </div>
  );
}

export function ErrorState({
  mensagem,
  onRetry,
  className,
}: {
  mensagem?: string;
  onRetry?: () => void;
  className?: string;
}) {
  const { tr } = useI18n();
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center rounded-2xl border border-destructive/30 bg-destructive/5 px-6 py-10 text-center",
        className,
      )}
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <AlertTriangle className="size-6" aria-hidden="true" />
      </span>
      <h2 className="mt-4 text-lg font-semibold">{tr("Não foi possível carregar", "We couldn't load this")}</h2>
      <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
        {mensagem ?? tr("Verifique sua conexão e tente novamente.", "Check your connection and try again.")}
      </p>
      {onRetry ? (
        <Button variant="outline" className="mt-5" onClick={onRetry}>
          {tr("Tentar novamente", "Try again")}
        </Button>
      ) : null}
    </div>
  );
}

export function PageHeader({ titulo, descricao, acao }: { titulo: string; descricao?: string; acao?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold text-primary sm:text-3xl">{titulo}</h1>
        {descricao ? <p className="mt-1 text-sm text-muted-foreground">{descricao}</p> : null}
      </div>
      {acao ? <div className="shrink-0">{acao}</div> : null}
    </div>
  );
}
