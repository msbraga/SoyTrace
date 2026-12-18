import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import { AuthLayout } from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { mensagemErro } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { meQuery } from "@/lib/queries";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — SoyTrace" },
      { name: "description", content: "Acesse sua conta SoyTrace para acompanhar os lotes de soja aos quais você está vinculado." },
      { property: "og:title", content: "Entrar — SoyTrace" },
      { property: "og:description", content: "Acesse sua conta SoyTrace para acompanhar os lotes de soja aos quais você está vinculado." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { tr } = useI18n();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (ativo && data.session) void navigate({ to: "/dashboard", replace: true });
    });
    return () => {
      ativo = false;
    };
  }, [navigate]);

  async function entrar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    if (!email.trim() || !senha) {
      setErro(tr("Informe e-mail e senha.", "Enter your email and password."));
      return;
    }
    setEnviando(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha });
    setEnviando(false);
    if (error) {
      setErro(mensagemErro(error, tr));
      return;
    }
    queryClient.removeQueries({ queryKey: meQuery.queryKey });
    await navigate({ to: "/dashboard", replace: true });
  }

  return (
    <AuthLayout titulo={tr("Entrar", "Sign in")} descricao={tr("Acesse os lotes aos quais você está vinculado.", "Access the batches you are linked to.")}>
      <form onSubmit={entrar} className="space-y-4" noValidate>
        <div>
          <Label htmlFor="email">{tr("E-mail", "Email")}</Label>
          <Input id="email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1.5 h-11" maxLength={255} required />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="senha">{tr("Senha", "Password")}</Label>
            <Link to="/recuperar-senha" className="text-xs font-semibold text-leaf-ink underline-offset-4 hover:text-primary hover:underline">
              {tr("Esqueci minha senha", "Forgot my password")}
            </Link>
          </div>
          <Input id="senha" type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} className="mt-1.5 h-11" maxLength={128} required />
        </div>
        {erro ? (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {erro}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="w-full" disabled={enviando}>
          {enviando ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {enviando ? tr("Entrando…", "Signing in…") : tr("Entrar", "Sign in")}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        {tr("Ainda não tem conta?", "Don't have an account yet?")}{" "}
        <Link to="/cadastro" className="font-semibold text-leaf-ink underline-offset-4 hover:text-primary hover:underline">
          {tr("Criar conta", "Create account")}
        </Link>
      </p>
    </AuthLayout>
  );
}
