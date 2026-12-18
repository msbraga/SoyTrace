import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { Arcos } from "@/components/Arcos";
import { LanguageToggle } from "@/components/LanguageToggle";
import { LogoCompleto } from "@/components/Logo";
import { Rodape } from "@/components/Rodape";

export function AuthLayout({ titulo, descricao, children, largo = false }: { titulo: string; descricao?: string; children: ReactNode; largo?: boolean }) {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-background">
      <Arcos className="absolute -left-24 top-40 hidden size-96 opacity-[0.12] md:block" />
      <Arcos className="absolute -right-28 bottom-24 hidden size-[28rem] rotate-180 opacity-[0.12] md:block" />
      <header className="relative mx-auto flex w-full max-w-5xl justify-end px-4 py-4">
        <LanguageToggle />
      </header>
      <main className="relative flex flex-1 flex-col items-center px-4 pb-12">
        <Link to="/dashboard" aria-label="SoyTrace" className="rounded-2xl focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
          <LogoCompleto className="w-72 sm:w-96" />
        </Link>
        <div className={largo ? "w-full max-w-2xl" : "w-full max-w-md"}>
          <div className="rounded-2xl border border-border bg-card p-6 shadow-card sm:p-8">
            <h1 className="text-2xl font-bold text-primary">{titulo}</h1>
            {descricao ? <p className="tagline mt-2 text-[13px] leading-relaxed text-muted-foreground">{descricao}</p> : null}
            <div className="mt-6">{children}</div>
          </div>
        </div>
      </main>
      <Rodape className="relative" />
    </div>
  );
}

export function FieldError({ children }: { children?: string | undefined }) {
  if (!children) return null;
  return (
    <p role="alert" className="mt-1 text-xs font-medium text-destructive">
      {children}
    </p>
  );
}
