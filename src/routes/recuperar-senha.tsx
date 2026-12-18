import { createFileRoute, Link } from "@tanstack/react-router";
import { Loader2, MailCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { z } from "zod";

import { AuthLayout } from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { mensagemErro } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/recuperar-senha")({
  head: () => ({
    meta: [
      { title: "Recuperar senha — SoyTrace" },
      { name: "description", content: "Receba por e-mail um link para definir uma nova senha da sua conta SoyTrace." },
      { property: "og:title", content: "Recuperar senha — SoyTrace" },
      { property: "og:description", content: "Receba por e-mail um link para definir uma nova senha da sua conta SoyTrace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RecuperarSenha,
});

function RecuperarSenha() {
  const { tr } = useI18n();
  const [email, setEmail] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    const ok = z.string().trim().email().max(255).safeParse(email);
    if (!ok.success) {
      setErro(tr("Informe um e-mail válido.", "Enter a valid email."));
      return;
    }
    setEnviando(true);
    const { error } = await supabase.auth.resetPasswordForEmail(ok.data, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setEnviando(false);
    if (error) {
      setErro(mensagemErro(error, tr));
      return;
    }
    setEnviado(true);
  }

  if (enviado) {
    return (
      <AuthLayout titulo={tr("Confira seu e-mail", "Check your email")}>
        <div className="flex flex-col items-center text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-accent text-primary">
            <MailCheck className="size-7" aria-hidden="true" />
          </span>
          <p className="mt-4 text-sm text-muted-foreground">
            {tr(
              `Se existir uma conta para ${email.trim()}, enviamos um link para definir uma nova senha.`,
              `If an account exists for ${email.trim()}, we sent a link to set a new password.`,
            )}
          </p>
          <Button asChild variant="outline" className="mt-6">
            <Link to="/auth">{tr("Voltar para entrar", "Back to sign in")}</Link>
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout titulo={tr("Recuperar senha", "Reset password")} descricao={tr("Enviaremos um link para você definir uma nova senha.", "We'll send you a link to set a new password.")}>
      <form onSubmit={enviar} className="space-y-4" noValidate>
        <div>
          <Label htmlFor="email">{tr("E-mail", "Email")}</Label>
          <Input id="email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1.5 h-11" maxLength={255} />
        </div>
        {erro ? (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {erro}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="w-full" disabled={enviando}>
          {enviando ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {tr("Enviar link", "Send link")}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm">
        <Link to="/auth" className="font-semibold text-leaf-ink underline-offset-4 hover:text-primary hover:underline">
          {tr("Voltar para entrar", "Back to sign in")}
        </Link>
      </p>
    </AuthLayout>
  );
}
