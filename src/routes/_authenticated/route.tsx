import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, Outlet, redirect } from "@tanstack/react-router";
import { FileText, Leaf, LogOut, Package, QrCode, UserCheck, type LucideIcon } from "lucide-react";

import { RoleBadge } from "@/components/Badges";
import { LanguageToggle } from "@/components/LanguageToggle";
import { Logo, LogoMark } from "@/components/Logo";
import { Rodape } from "@/components/Rodape";
import { FullPageLoading } from "@/components/States";
import { Button } from "@/components/ui/button";
import { useSignOut } from "@/hooks/use-sign-out";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { meQuery, pendentesCountQuery } from "@/lib/queries";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ context, location }) => {
    const me = await context.queryClient.fetchQuery(meQuery);
    if (!me) {
      context.queryClient.removeQueries({ queryKey: meQuery.queryKey });
      throw redirect({ to: "/auth" });
    }
    if (!me.aprovado && location.pathname !== "/pendente") {
      throw redirect({ to: "/pendente" });
    }
    return { me };
  },
  pendingComponent: FullPageLoading,
  component: AppShell,
});

type Item = { to: "/dashboard" | "/conformidade" | "/documentos" | "/passaporte" | "/admin/contas"; icon: LucideIcon; rotulo: string; curto: string };

function AppShell() {
  const { me } = Route.useRouteContext();
  const { tr } = useI18n();
  const sair = useSignOut();
  const ehAdmin = me.role === "admin";
  const pendentes = useQuery({ ...pendentesCountQuery, enabled: ehAdmin && me.aprovado });

  const itens: Item[] = [
    { to: "/dashboard", icon: Package, rotulo: tr("Lotes", "Batches"), curto: tr("Lotes", "Batches") },
    { to: "/conformidade", icon: Leaf, rotulo: tr("Conformidade Ambiental", "Environmental Compliance"), curto: tr("Conformidade", "Compliance") },
    { to: "/documentos", icon: FileText, rotulo: tr("Documentos", "Documents"), curto: tr("Documentos", "Documents") },
    { to: "/passaporte", icon: QrCode, rotulo: tr("Passaporte Digital", "Digital Passport"), curto: tr("Passaporte", "Passport") },
  ];
  if (ehAdmin) itens.push({ to: "/admin/contas", icon: UserCheck, rotulo: tr("Contas", "Accounts"), curto: tr("Contas", "Accounts") });

  const contador = (to: Item["to"]) =>
    to === "/admin/contas" && pendentes.data && pendentes.data > 0 ? (
      <span className="rounded-full bg-gold px-1.5 text-[10px] font-bold leading-4 text-gold-foreground" aria-label={tr(`${pendentes.data} pendentes`, `${pendentes.data} pending`)}>
        {pendentes.data}
      </span>
    ) : null;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-[4.5rem] w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
          <Link to="/dashboard" aria-label="SoyTrace" className="shrink-0 rounded-lg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
            <Logo prioridade className="hidden sm:block" />
            <LogoMark className="sm:hidden" />
          </Link>
          {me.aprovado ? (
            <nav className="ml-6 hidden items-center gap-1 lg:flex" aria-label={tr("Navegação principal", "Main navigation")}>
              {itens.map((i) => (
                <Link
                  key={i.to}
                  to={i.to}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground [&>svg]:text-leaf"
                  activeProps={{ className: "bg-accent text-primary" }}
                >
                  <i.icon className="size-4" aria-hidden="true" />
                  {i.rotulo}
                  {contador(i.to)}
                </Link>
              ))}
            </nav>
          ) : null}
          <div className="ml-auto flex min-w-0 items-center gap-2">
            {me.role ? <RoleBadge role={me.role} className="hidden xs:inline-flex sm:inline-flex" /> : null}
            <LanguageToggle
              onChange={(lang) => {
                void supabase.from("profiles").update({ idioma: lang }).eq("id", me.userId);
              }}
            />
            <Button variant="ghost" size="sm" onClick={() => void sair()}>
              <LogOut aria-hidden="true" />
              <span className="hidden sm:inline">{tr("Sair", "Sign out")}</span>
              <span className="sr-only sm:hidden">{tr("Sair", "Sign out")}</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
        <Outlet />
      </main>

      <Rodape className={cn(me.aprovado && "pb-20 lg:pb-0")} />

      {me.aprovado ? (
        <nav
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
          aria-label={tr("Navegação principal", "Main navigation")}
        >
          <div className="mx-auto flex max-w-xl">
            {itens.map((i) => (
              <Link
                key={i.to}
                to={i.to}
                className="relative flex min-w-0 flex-1 flex-col items-center gap-0.5 px-1 py-2.5 text-[11px] font-medium text-muted-foreground"
                activeProps={{ className: "text-primary [&>span:first-child]:bg-accent" }}
              >
                <span className="flex h-7 w-12 items-center justify-center rounded-full transition-colors">
                  <i.icon className="size-5" aria-hidden="true" />
                </span>
                <span className="max-w-full truncate">{i.curto}</span>
                <span className="absolute right-2 top-1.5">{contador(i.to)}</span>
              </Link>
            ))}
          </div>
        </nav>
      ) : null}
    </div>
  );
}
