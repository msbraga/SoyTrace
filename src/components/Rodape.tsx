import { Link } from "@tanstack/react-router";

import { Logo } from "@/components/Logo";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function Rodape({ className }: { className?: string }) {
  const { tr } = useI18n();
  return (
    <footer className={cn("border-t border-border bg-background", className)}>
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-4 px-6 py-6 text-center text-xs text-muted-foreground sm:flex-row sm:justify-between sm:text-left">
        <Link to="/dashboard" aria-label="SoyTrace" className="shrink-0 rounded-lg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
          <Logo className="h-9" />
        </Link>
        <p>
          © {new Date().getFullYear()} SoyTrace ·{" "}
          {tr("Novas contas passam por aprovação antes do primeiro acesso.", "New accounts are reviewed before first access.")}
        </p>
      </div>
    </footer>
  );
}
