import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { AuthLayout } from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { mensagemErro } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";

const CHAVE = "soytrace.recovery";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Nova senha — SoyTrace" },
      { name: "description", content: "Defina uma nova senha para a sua conta SoyTrace." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Nova senha — SoyTrace" },
      { property: "og:description", content: "Defina uma nova senha para a sua conta SoyTrace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

type Estado = "verificando" | "pronto" | "invalido";

function ResetPassword() {
  const { tr } = useI18n();
  const navigate = useNavigate();
  const [estado, setEstado] = useState<Estado>("verificando");
  const [senha, setSenha] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let ativo = true;
    const hash = window.location.hash;
    const comErro = hash.includes("error=") || hash.includes("error_code=");
    if (hash.includes("type=recovery") && !comErro) {
      try {
        window.sessionStorage.setItem(CHAVE, "1");
      } catch {
        // segue sem persistir
      }
    }
    let marcado = hash.includes("type=recovery") && !comErro;
    try {
      marcado = marcado || window.sessionStorage.getItem(CHAVE) === "1";
    } catch {
      // segue com o valor do link
    }
    void supabase.auth.getSession().then(({ data }) => {
      if (!ativo) return;
      setEstado(marcado && !comErro && data.session ? "pronto" : "invalido");
    });
    return () => {
      ativo = false;
    };
  }, []);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    if (senha.length < 8) {
      setErro(tr("Use pelo menos 8 caracteres.", "Use at least 8 characters."));
      return;
    }
    if (senha !== confirmar) {
      setErro(tr("As senhas não coincidem.", "The passwords don't match."));
      return;
    }
    setEnviando(true);
    const { error } = await supabase.auth.updateUser({ password: senha });
    setEnviando(false);
    if (error) {
      setErro(mensagemErro(error, tr));
      return;
    }
    try {
      window.sessionStorage.removeItem(CHAVE);
    } catch {
      // nada a limpar
    }
    toast.success(tr("Senha atualizada.", "Password updated."));
    await navigate({ to: "/dashboard", replace: true });
  }

  if (estado === "verificando") {
    return (
      <AuthLayout titulo={tr("Nova senha", "New password")}>
        <div role="status" className="flex items-center gap-3 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          {tr("Validando o link…", "Checking the link…")}
        </div>
      </AuthLayout>
    );
  }

  if (estado === "invalido") {
    return (
      <AuthLayout titulo={tr("Link inválido ou expirado", "Invalid or expired link")} descricao={tr("Peça um novo link para definir sua senha.", "Request a new link to set your password.")}>
        <Button asChild size="lg" className="w-full">
          <Link to="/recuperar-senha">{tr("Pedir novo link", "Request a new link")}</Link>
        </Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout titulo={tr("Nova senha", "New password")} descricao={tr("Escolha uma senha com pelo menos 8 caracteres.", "Choose a password with at least 8 characters.")}>
      <form onSubmit={salvar} className="space-y-4" noValidate>
        <div>
          <Label htmlFor="senha">{tr("Nova senha", "New password")}</Label>
          <Input id="senha" type="password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} className="mt-1.5 h-11" maxLength={128} />
        </div>
        <div>
          <Label htmlFor="confirmar">{tr("Confirmar senha", "Confirm password")}</Label>
          <Input id="confirmar" type="password" autoComplete="new-password" value={confirmar} onChange={(e) => setConfirmar(e.target.value)} className="mt-1.5 h-11" maxLength={128} />
        </div>
        {erro ? (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {erro}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="w-full" disabled={enviando}>
          {enviando ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {tr("Salvar nova senha", "Save new password")}
        </Button>
      </form>
    </AuthLayout>
  );
}
