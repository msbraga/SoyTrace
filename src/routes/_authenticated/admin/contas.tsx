import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { Check, Loader2, RotateCcw, UserCheck, X } from "lucide-react";
import { toast } from "sonner";

import { AccountStatusBadge, RoleBadge } from "@/components/Badges";
import { RouteError } from "@/components/RouteError";
import { EmptyState, LoadingState, PageHeader } from "@/components/States";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { mensagemErro } from "@/lib/errors";
import { formatarData, useI18n } from "@/lib/i18n";
import { ACCOUNT_STATUS_LABEL, type AccountStatus } from "@/lib/labels";
import { PAISES } from "@/lib/paises";
import { contasQuery } from "@/lib/queries";
import { cn } from "@/lib/utils";

const STATUS: AccountStatus[] = ["pendente", "aprovado", "rejeitado"];

export const Route = createFileRoute("/_authenticated/admin/contas")({
  head: () => ({
    meta: [
      { title: "Aprovação de contas — SoyTrace" },
      { name: "description", content: "Aprovação e revisão das contas cadastradas no SoyTrace." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Aprovação de contas — SoyTrace" },
      { property: "og:description", content: "Aprovação e revisão das contas cadastradas no SoyTrace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): { status?: AccountStatus } => {
    const v = s["status"];
    return v === "aprovado" || v === "rejeitado" || v === "pendente" ? { status: v } : {};
  },
  loaderDeps: ({ search }) => ({ status: search.status ?? "pendente" }),
  beforeLoad: ({ context }) => {
    if (context.me.role !== "admin") throw redirect({ to: "/dashboard" });
  },
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(contasQuery(deps.status)),
  pendingComponent: () => <LoadingState linhas={3} />,
  errorComponent: RouteError,
  component: Contas,
});

function Contas() {
  const { tr, locale, lang } = useI18n();
  const search = Route.useSearch();
  const status: AccountStatus = search.status ?? "pendente";
  const queryClient = useQueryClient();
  const { data: contas } = useSuspenseQuery(contasQuery(status));

  const definir = useMutation({
    mutationFn: async (v: { userId: string; status: AccountStatus }) => {
      const { error } = await supabase.rpc("admin_definir_status", { _user_id: v.userId, _status: v.status });
      if (error) throw error;
      return v.status;
    },
    onSuccess: async (novo) => {
      toast.success(
        novo === "aprovado" ? tr("Conta aprovada.", "Account approved.") : novo === "rejeitado" ? tr("Conta rejeitada.", "Account rejected.") : tr("Conta voltou para análise.", "Account moved back to review."),
      );
      await queryClient.invalidateQueries({ queryKey: ["admin-contas"] });
    },
    onError: (e) => toast.error(mensagemErro(e, tr)),
  });

  const nomePais = (codigo: string) => {
    const p = PAISES.find((x) => x.codigo === codigo);
    return p ? (lang === "pt" ? p.pt : p.en) : codigo;
  };

  return (
    <>
      <PageHeader titulo={tr("Aprovação de contas", "Account approval")} descricao={tr("Contas novas só acessam os lotes depois de aprovadas.", "New accounts can only access batches after approval.")} />

      <div className="mb-5 flex gap-1 rounded-xl border border-border bg-card p-1" role="tablist" aria-label={tr("Situação", "Status")}>
        {STATUS.map((s) => (
          <Link
            key={s}
            to="/admin/contas"
            search={s === "pendente" ? {} : { status: s }}
            role="tab"
            aria-selected={status === s}
            className={cn(
              "flex-1 rounded-lg px-3 py-2 text-center text-sm font-semibold transition-colors",
              status === s ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
            )}
          >
            {s === "pendente" ? tr("Pendentes", "Pending") : s === "aprovado" ? tr("Aprovadas", "Approved") : tr("Rejeitadas", "Rejected")}
          </Link>
        ))}
      </div>

      {contas.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          titulo={status === "pendente" ? tr("Nenhuma conta aguardando", "No accounts waiting") : tr("Nenhuma conta nesta situação", "No accounts in this status")}
          descricao={status === "pendente" ? tr("Novos cadastros aparecem aqui para análise.", "New registrations show up here for review.") : tr(`Não há contas com situação "${ACCOUNT_STATUS_LABEL[status].pt.toLowerCase()}".`, `There are no ${ACCOUNT_STATUS_LABEL[status].en.toLowerCase()} accounts.`)}
        />
      ) : (
        <ul className="space-y-3">
          {contas.map((c) => (
            <li key={c.id} className="rounded-2xl border border-border bg-card p-4 shadow-card">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-base font-semibold">{c.nome || c.email}</p>
                    {c.role ? <RoleBadge role={c.role} /> : null}
                    <AccountStatusBadge status={c.status} />
                  </div>
                  <p className="truncate text-sm text-muted-foreground">{c.empresa || "—"}</p>
                  <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
                    <div className="min-w-0">
                      <dt className="text-xs text-muted-foreground">{tr("E-mail", "Email")}</dt>
                      <dd className="truncate">{c.email}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-xs text-muted-foreground">{c.tipo_documento === "cpf" ? "CPF" : c.tipo_documento === "cnpj" ? "CNPJ" : "Tax ID"}</dt>
                      <dd className="truncate font-mono text-[13px]">{c.documento ?? "—"}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-xs text-muted-foreground">{tr("País · Telefone", "Country · Phone")}</dt>
                      <dd className="truncate">
                        {nomePais(c.pais)} · {c.telefone || "—"}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-xs text-muted-foreground">{tr("Cadastro", "Registered")}</dt>
                      <dd>{formatarData(c.created_at, locale)}</dd>
                    </div>
                  </dl>
                </div>
                <div className="flex shrink-0 gap-2">
                  {c.status !== "rejeitado" && c.role !== "admin" ? (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="outline" disabled={definir.isPending}>
                          <X aria-hidden="true" />
                          {c.status === "aprovado" ? tr("Revogar", "Revoke") : tr("Rejeitar", "Reject")}
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>{tr(`Rejeitar a conta de ${c.nome || c.email}?`, `Reject ${c.nome || c.email}'s account?`)}</AlertDialogTitle>
                          <AlertDialogDescription>
                            {tr("A pessoa perde o acesso aos lotes na hora. Você pode reverter depois.", "This person loses access to batches immediately. You can undo this later.")}
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>{tr("Cancelar", "Cancel")}</AlertDialogCancel>
                          <AlertDialogAction onClick={() => definir.mutate({ userId: c.id, status: "rejeitado" })}>{tr("Rejeitar conta", "Reject account")}</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  ) : null}
                  {c.status === "rejeitado" ? (
                    <Button variant="outline" disabled={definir.isPending} onClick={() => definir.mutate({ userId: c.id, status: "pendente" })}>
                      <RotateCcw aria-hidden="true" />
                      {tr("Voltar para análise", "Move back to review")}
                    </Button>
                  ) : null}
                  {c.status !== "aprovado" ? (
                    <Button disabled={definir.isPending} onClick={() => definir.mutate({ userId: c.id, status: "aprovado" })}>
                      {definir.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Check aria-hidden="true" />}
                      {tr("Aprovar", "Approve")}
                    </Button>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
