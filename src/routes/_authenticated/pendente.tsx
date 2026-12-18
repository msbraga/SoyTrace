import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { Hourglass, Loader2, ShieldX } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useSignOut } from "@/hooks/use-sign-out";
import { useI18n } from "@/lib/i18n";
import { ROLE_LABEL } from "@/lib/labels";
import { meQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/pendente")({
  head: () => ({
    meta: [
      { title: "Conta em análise — SoyTrace" },
      { name: "description", content: "Sua conta SoyTrace aguarda a aprovação de um administrador." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Conta em análise — SoyTrace" },
      { property: "og:description", content: "Sua conta SoyTrace aguarda a aprovação de um administrador." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: ({ context }) => {
    if (context.me.aprovado) throw redirect({ to: "/dashboard" });
  },
  component: Pendente,
});

function Pendente() {
  const { me } = Route.useRouteContext();
  const { tr } = useI18n();
  const queryClient = useQueryClient();
  const router = useRouter();
  const sair = useSignOut();
  const [verificando, setVerificando] = useState(false);
  const rejeitada = me.profile?.status === "rejeitado";

  async function verificar() {
    setVerificando(true);
    await queryClient.invalidateQueries({ queryKey: meQuery.queryKey });
    await router.invalidate();
    setVerificando(false);
  }

  return (
    <div className="mx-auto mt-6 max-w-lg rounded-2xl border border-border bg-card p-6 text-center shadow-card sm:p-8">
      <span className={`mx-auto flex size-16 items-center justify-center rounded-full ${rejeitada ? "bg-destructive/10 text-destructive" : "bg-warning-soft text-warning-ink"}`}>
        {rejeitada ? <ShieldX className="size-8" aria-hidden="true" /> : <Hourglass className="size-8" aria-hidden="true" />}
      </span>
      <h1 className="mt-5 text-2xl font-bold">
        {rejeitada ? tr("Cadastro não aprovado", "Registration not approved") : tr("Conta em análise", "Account under review")}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {rejeitada
          ? tr("Um administrador analisou seu cadastro e não o aprovou. Fale com a equipe SoyTrace se achar que foi um engano.", "An administrator reviewed your registration and did not approve it. Contact the SoyTrace team if you think this is a mistake.")
          : tr("Recebemos seu cadastro. Um administrador vai analisar seus dados e liberar o acesso aos lotes.", "We received your registration. An administrator will review your details and unlock access to batches.")}
      </p>
      <dl className="mt-6 grid gap-3 rounded-xl bg-background p-4 text-left text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">{tr("E-mail", "Email")}</dt>
          <dd className="truncate font-medium">{me.email}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{tr("Papel", "Role")}</dt>
          <dd className="font-medium">{me.role ? tr(ROLE_LABEL[me.role].pt, ROLE_LABEL[me.role].en) : "—"}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-xs text-muted-foreground">{tr("Empresa", "Company")}</dt>
          <dd className="font-medium">{me.profile?.empresa || "—"}</dd>
        </div>
      </dl>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
        {!rejeitada ? (
          <Button onClick={() => void verificar()} disabled={verificando}>
            {verificando ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            {tr("Verificar novamente", "Check again")}
          </Button>
        ) : null}
        <Button variant="outline" onClick={() => void sair()}>
          {tr("Sair", "Sign out")}
        </Button>
      </div>
    </div>
  );
}
