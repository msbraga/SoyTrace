import { createFileRoute, Link } from "@tanstack/react-router";
import { Loader2, MailCheck, Ship, Sprout, Truck, Warehouse, type LucideIcon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { z } from "zod";

import { AuthLayout, FieldError } from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { mensagemErro } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { ROLE_DESC, ROLE_LABEL, type PapelCadastro } from "@/lib/labels";
import { PAISES } from "@/lib/paises";
import { documentoValido, type TipoDocumento } from "@/lib/validation";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/cadastro")({
  head: () => ({
    meta: [
      { title: "Criar conta — SoyTrace" },
      { name: "description", content: "Cadastre-se no SoyTrace como produtor, transportador, armazém ou importador de soja." },
      { property: "og:title", content: "Criar conta — SoyTrace" },
      { property: "og:description", content: "Cadastre-se no SoyTrace como produtor, transportador, armazém ou importador de soja." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Cadastro,
});

const PAPEIS: { valor: PapelCadastro; icon: LucideIcon }[] = [
  { valor: "produtor", icon: Sprout },
  { valor: "transportador", icon: Truck },
  { valor: "armazem", icon: Warehouse },
  { valor: "importador", icon: Ship },
];

type Campos = "papel" | "nome" | "email" | "senha" | "documento" | "empresa" | "pais" | "telefone";

function Cadastro() {
  const { tr, lang } = useI18n();
  const [papel, setPapel] = useState<PapelCadastro | null>(null);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [tipoDoc, setTipoDoc] = useState<TipoDocumento>("cnpj");
  const [documento, setDocumento] = useState("");
  const [empresa, setEmpresa] = useState("");
  const [pais, setPais] = useState("BR");
  const [telefone, setTelefone] = useState("");
  const [erros, setErros] = useState<Partial<Record<Campos, string>>>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [concluido, setConcluido] = useState(false);

  function escolherPapel(novo: PapelCadastro) {
    setPapel(novo);
    if (novo === "importador" && pais === "BR" && documento === "") {
      setTipoDoc("tax_id");
    }
  }

  function validar(): boolean {
    const e: Partial<Record<Campos, string>> = {};
    if (!papel) e.papel = tr("Escolha seu papel na cadeia.", "Choose your role in the chain.");
    if (nome.trim().length < 2) e.nome = tr("Informe seu nome completo.", "Enter your full name.");
    if (!z.string().trim().email().max(255).safeParse(email).success) e.email = tr("Informe um e-mail válido.", "Enter a valid email.");
    if (senha.length < 8) e.senha = tr("Use pelo menos 8 caracteres.", "Use at least 8 characters.");
    if (!documentoValido(tipoDoc, documento)) {
      e.documento =
        tipoDoc === "cpf"
          ? tr("CPF inválido. Confira os 11 dígitos.", "Invalid CPF. Check the 11 digits.")
          : tipoDoc === "cnpj"
            ? tr("CNPJ inválido. Confira os 14 dígitos.", "Invalid CNPJ. Check the 14 digits.")
            : tr("Informe o tax ID (5 a 30 letras ou números).", "Enter the tax ID (5 to 30 letters or digits).");
    }
    if (empresa.trim().length < 2) e.empresa = tr("Informe a empresa.", "Enter the company.");
    if (!pais) e.pais = tr("Escolha o país.", "Choose the country.");
    if (telefone.replace(/\D/g, "").length < 8) e.telefone = tr("Informe um telefone com DDD ou código do país.", "Enter a phone number with area or country code.");
    setErros(e);
    return Object.keys(e).length === 0;
  }

  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    setErroGeral(null);
    if (!validar() || !papel) return;
    setEnviando(true);
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password: senha,
      options: {
        emailRedirectTo: `${window.location.origin}/auth`,
        data: {
          role: papel,
          nome: nome.trim().slice(0, 120),
          empresa: empresa.trim().slice(0, 160),
          documento: documento.trim().slice(0, 40),
          tipo_documento: tipoDoc,
          pais,
          telefone: telefone.trim().slice(0, 30),
          idioma: lang,
        },
      },
    });
    setEnviando(false);
    if (error) {
      setErroGeral(mensagemErro(error, tr));
      return;
    }
    setConcluido(true);
  }

  if (concluido) {
    return (
      <AuthLayout titulo={tr("Quase lá", "Almost there")}>
        <div className="flex flex-col items-center text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-accent text-primary">
            <MailCheck className="size-7" aria-hidden="true" />
          </span>
          <ol className="mt-5 space-y-3 text-left text-sm">
            <li className="flex gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">1</span>
              <span>{tr(`Confirme seu e-mail pelo link que enviamos para ${email.trim()}.`, `Confirm your email using the link we sent to ${email.trim()}.`)}</span>
            </li>
            <li className="flex gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">2</span>
              <span>{tr("Um administrador do SoyTrace analisa e aprova sua conta.", "A SoyTrace administrator reviews and approves your account.")}</span>
            </li>
            <li className="flex gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">3</span>
              <span>{tr("Depois da aprovação, você entra e vê os seus lotes.", "Once approved, you sign in and see your batches.")}</span>
            </li>
          </ol>
          <Button asChild variant="outline" className="mt-6">
            <Link to="/auth">{tr("Ir para entrar", "Go to sign in")}</Link>
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      largo
      titulo={tr("Criar conta", "Create account")}
      descricao={tr("O papel escolhido é permanente e define o que você pode fazer.", "The role you choose is permanent and defines what you can do.")}
    >
      <form onSubmit={enviar} className="space-y-5" noValidate>
        <fieldset>
          <legend className="text-sm font-medium">{tr("Seu papel na cadeia", "Your role in the chain")}</legend>
          <div className="mt-2 grid grid-cols-2 gap-2.5" role="radiogroup">
            {PAPEIS.map(({ valor, icon: Icon }) => {
              const ativo = papel === valor;
              return (
                <button
                  key={valor}
                  type="button"
                  role="radio"
                  aria-checked={ativo}
                  onClick={() => escolherPapel(valor)}
                  className={cn(
                    "flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                    ativo ? "border-primary bg-accent" : "border-border bg-background hover:border-leaf",
                  )}
                >
                  <span className={cn("flex size-9 items-center justify-center rounded-lg", ativo ? "bg-primary text-primary-foreground" : "bg-secondary text-primary")}>
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-semibold">{tr(ROLE_LABEL[valor].pt, ROLE_LABEL[valor].en)}</span>
                  <span className="text-xs text-muted-foreground">{tr(ROLE_DESC[valor].pt, ROLE_DESC[valor].en)}</span>
                </button>
              );
            })}
          </div>
          <FieldError>{erros.papel}</FieldError>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="nome">{tr("Nome completo", "Full name")}</Label>
            <Input id="nome" autoComplete="name" value={nome} onChange={(e) => setNome(e.target.value)} className="mt-1.5 h-11" maxLength={120} />
            <FieldError>{erros.nome}</FieldError>
          </div>
          <div>
            <Label htmlFor="email">{tr("E-mail", "Email")}</Label>
            <Input id="email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1.5 h-11" maxLength={255} />
            <FieldError>{erros.email}</FieldError>
          </div>
          <div>
            <Label htmlFor="senha">{tr("Senha", "Password")}</Label>
            <Input id="senha" type="password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} className="mt-1.5 h-11" maxLength={128} />
            <FieldError>{erros.senha}</FieldError>
          </div>
          <div>
            <Label htmlFor="empresa">{tr("Empresa", "Company")}</Label>
            <Input id="empresa" autoComplete="organization" value={empresa} onChange={(e) => setEmpresa(e.target.value)} className="mt-1.5 h-11" maxLength={160} />
            <FieldError>{erros.empresa}</FieldError>
          </div>
          <div>
            <Label htmlFor="pais">{tr("País", "Country")}</Label>
            <Select value={pais} onValueChange={setPais}>
              <SelectTrigger id="pais" className="mt-1.5 h-11 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAISES.map((p) => (
                  <SelectItem key={p.codigo} value={p.codigo}>
                    {tr(p.pt, p.en)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError>{erros.pais}</FieldError>
          </div>
          <div>
            <Label htmlFor="tipo-doc">{tr("Tipo de documento", "Document type")}</Label>
            <Select value={tipoDoc} onValueChange={(v) => setTipoDoc(v as TipoDocumento)}>
              <SelectTrigger id="tipo-doc" className="mt-1.5 h-11 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cnpj">CNPJ</SelectItem>
                <SelectItem value="cpf">CPF</SelectItem>
                <SelectItem value="tax_id">{tr("Tax ID (estrangeiro)", "Tax ID (foreign)")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="documento">{tipoDoc === "cpf" ? "CPF" : tipoDoc === "cnpj" ? "CNPJ" : "Tax ID"}</Label>
            <Input
              id="documento"
              inputMode={tipoDoc === "tax_id" ? "text" : "numeric"}
              value={documento}
              onChange={(e) => setDocumento(e.target.value)}
              placeholder={tipoDoc === "cpf" ? "000.000.000-00" : tipoDoc === "cnpj" ? "00.000.000/0000-00" : "NL859123456B01"}
              className="mt-1.5 h-11"
              maxLength={40}
            />
            <FieldError>{erros.documento}</FieldError>
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="telefone">{tr("Telefone", "Phone")}</Label>
            <Input id="telefone" type="tel" inputMode="tel" autoComplete="tel" value={telefone} onChange={(e) => setTelefone(e.target.value)} placeholder="+55 65 99999-0000" className="mt-1.5 h-11" maxLength={30} />
            <FieldError>{erros.telefone}</FieldError>
          </div>
        </div>

        {erroGeral ? (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {erroGeral}
          </p>
        ) : null}

        <Button type="submit" size="lg" className="w-full" disabled={enviando}>
          {enviando ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {enviando ? tr("Criando conta…", "Creating account…") : tr("Criar conta", "Create account")}
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          {tr("Sua conta fica pendente até a aprovação de um administrador.", "Your account stays pending until an administrator approves it.")}
        </p>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        {tr("Já tem conta?", "Already have an account?")}{" "}
        <Link to="/auth" className="font-semibold text-leaf-ink underline-offset-4 hover:text-primary hover:underline">
          {tr("Entrar", "Sign in")}
        </Link>
      </p>
    </AuthLayout>
  );
}
