import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Loader2, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { FieldError } from "@/components/AuthLayout";
import { FazendaDialog } from "@/components/lotes/FazendaDialog";
import { TalhaoDialog } from "@/components/lotes/TalhaoDialog";
import { identificadorValido, novoVinculo, VinculoCampos, type VinculoForm } from "@/components/lotes/VinculoCampos";
import { RouteError } from "@/components/RouteError";
import { LoadingState, PageHeader } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { mensagemErro } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { ETAPA_PADRAO } from "@/lib/labels";
import { fazendasQuery } from "@/lib/queries";
import { lerVolume, safraValida } from "@/lib/validation";

export const Route = createFileRoute("/_authenticated/lotes/novo")({
  head: () => ({
    meta: [
      { title: "Novo lote — SoyTrace" },
      { name: "description", content: "Crie um lote de soja a partir de um talhão e vincule transportador, armazém e importador." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Novo lote — SoyTrace" },
      { property: "og:description", content: "Crie um lote de soja a partir de um talhão e vincule transportador, armazém e importador." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: ({ context }) => {
    if (context.me.role !== "produtor") throw redirect({ to: "/dashboard" });
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(fazendasQuery(context.me.userId)),
  pendingComponent: () => <LoadingState linhas={3} />,
  errorComponent: RouteError,
  component: NovoLote,
});

function safraAtual(): string {
  const agora = new Date();
  const inicio = agora.getMonth() >= 6 ? agora.getFullYear() : agora.getFullYear() - 1;
  return `${inicio}/${String((inicio + 1) % 100).padStart(2, "0")}`;
}

function Secao({ numero, titulo, descricao, children }: { numero: number; titulo: string; descricao: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4 shadow-card sm:p-6">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{numero}</span>
        <div>
          <h2 className="text-lg font-semibold">{titulo}</h2>
          <p className="text-sm text-muted-foreground">{descricao}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function NovoLote() {
  const { me } = Route.useRouteContext();
  const { tr, lang } = useI18n();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: fazendas } = useSuspenseQuery(fazendasQuery(me.userId));

  const [fazendaId, setFazendaId] = useState<string>(fazendas[0]?.id ?? "");
  const [talhaoId, setTalhaoId] = useState<string>(fazendas[0]?.talhoes[0]?.id ?? "");
  const [safra, setSafra] = useState(safraAtual);
  const [volume, setVolume] = useState("");
  const [vinculos, setVinculos] = useState<VinculoForm[]>([]);
  const [erros, setErros] = useState<{ talhao?: string; safra?: string; volume?: string; vinculos: Record<string, string> }>({ vinculos: {} });
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [dialogFazenda, setDialogFazenda] = useState(false);
  const [dialogTalhao, setDialogTalhao] = useState(false);

  const fazenda = fazendas.find((f) => f.id === fazendaId);
  const talhoes = fazenda?.talhoes ?? [];

  function trocarFazenda(id: string) {
    setFazendaId(id);
    setTalhaoId(fazendas.find((f) => f.id === id)?.talhoes[0]?.id ?? "");
  }

  const criar = useMutation({
    mutationFn: async (volumeNum: number) => {
      const { data, error } = await supabase.rpc("criar_lote", {
        _talhao_id: talhaoId,
        _safra: safra.trim(),
        _volume_t: volumeNum,
        _vinculos: vinculos.map((v) => ({
          papel: v.papel,
          identificador: v.identificador.trim(),
          etapa: v.etapa.trim() || (lang === "pt" ? ETAPA_PADRAO[v.papel].pt : ETAPA_PADRAO[v.papel].en),
        })),
      });
      if (error) throw error;
      return data;
    },
    onSuccess: async (loteId) => {
      await queryClient.invalidateQueries({ queryKey: ["lotes"] });
      toast.success(tr("Lote criado.", "Batch created."));
      await navigate({ to: "/lotes/$loteId", params: { loteId } });
    },
    onError: (e) => setErroGeral(mensagemErro(e, tr)),
  });

  function enviar(e: FormEvent) {
    e.preventDefault();
    setErroGeral(null);
    const novo: typeof erros = { vinculos: {} };
    if (!talhaoId) novo.talhao = tr("Escolha a fazenda e o talhão de origem.", "Choose the origin farm and plot.");
    if (!safraValida(safra)) novo.safra = tr("Use o formato 2025/26.", "Use the format 2025/26.");
    const v = lerVolume(volume, lang);
    if (v === null) novo.volume = tr("Informe o volume em toneladas.", "Enter the volume in tonnes.");
    for (const vinc of vinculos) {
      if (!identificadorValido(vinc.identificador)) novo.vinculos[vinc.chave] = tr("Informe um e-mail ou CNPJ válido.", "Enter a valid email or tax ID.");
    }
    if (vinculos.filter((x) => x.papel === "importador").length > 1) {
      setErroGeral(tr("Cada lote aceita apenas um importador.", "Each batch accepts only one importer."));
      setErros(novo);
      return;
    }
    setErros(novo);
    if (novo.talhao || novo.safra || novo.volume || Object.keys(novo.vinculos).length > 0) return;
    if (v !== null) criar.mutate(v);
  }

  return (
    <>
      <Link to="/dashboard" className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" />
        {tr("Voltar para lotes", "Back to batches")}
      </Link>
      <PageHeader titulo={tr("Novo lote", "New batch")} descricao={tr("Defina a origem, o volume e quem participa da cadeia.", "Set the origin, the volume and who takes part in the chain.")} />

      <form onSubmit={enviar} className="space-y-4" noValidate>
        <Secao numero={1} titulo={tr("Origem", "Origin")} descricao={tr("Fazenda e talhão onde a soja foi produzida.", "Farm and plot where the soy was grown.")}>
          {fazendas.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-background p-5 text-center">
              <p className="text-sm text-muted-foreground">{tr("Você ainda não cadastrou nenhuma fazenda.", "You haven't added a farm yet.")}</p>
              <Button type="button" className="mt-3" onClick={() => setDialogFazenda(true)}>
                <Plus aria-hidden="true" />
                {tr("Cadastrar fazenda", "Add farm")}
              </Button>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <div className="flex items-center justify-between">
                  <Label htmlFor="fazenda">{tr("Fazenda", "Farm")}</Label>
                  <button type="button" className="text-xs font-semibold text-leaf-ink underline-offset-4 hover:text-primary hover:underline" onClick={() => setDialogFazenda(true)}>
                    + {tr("Nova fazenda", "New farm")}
                  </button>
                </div>
                <Select value={fazendaId} onValueChange={trocarFazenda}>
                  <SelectTrigger id="fazenda" className="mt-1.5 h-11 w-full">
                    <SelectValue placeholder={tr("Escolha a fazenda", "Choose the farm")} />
                  </SelectTrigger>
                  <SelectContent>
                    {fazendas.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {fazenda ? <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">CAR {fazenda.numero_car}</p> : null}
              </div>
              <div className="min-w-0">
                <div className="flex items-center justify-between">
                  <Label htmlFor="talhao">{tr("Talhão", "Plot")}</Label>
                  {fazenda ? (
                    <button type="button" className="text-xs font-semibold text-leaf-ink underline-offset-4 hover:text-primary hover:underline" onClick={() => setDialogTalhao(true)}>
                      + {tr("Novo talhão", "New plot")}
                    </button>
                  ) : null}
                </div>
                <Select value={talhaoId} onValueChange={setTalhaoId} disabled={talhoes.length === 0}>
                  <SelectTrigger id="talhao" className="mt-1.5 h-11 w-full">
                    <SelectValue placeholder={talhoes.length === 0 ? tr("Cadastre um talhão", "Add a plot") : tr("Escolha o talhão", "Choose the plot")} />
                  </SelectTrigger>
                  <SelectContent>
                    {talhoes.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.nome}
                        {t.area_ha ? ` · ${Number(t.area_ha)} ha` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError>{erros.talhao}</FieldError>
              </div>
            </div>
          )}
          {fazendas.length === 0 ? <FieldError>{erros.talhao}</FieldError> : null}
        </Secao>

        <Secao numero={2} titulo={tr("Lote", "Batch")} descricao={tr("Safra e volume desta carga.", "Crop year and volume of this cargo.")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="safra">{tr("Safra", "Crop year")}</Label>
              <Input id="safra" value={safra} onChange={(e) => setSafra(e.target.value)} placeholder="2025/26" className="mt-1.5 h-11" maxLength={7} />
              <FieldError>{erros.safra}</FieldError>
            </div>
            <div>
              <Label htmlFor="volume">{tr("Volume (toneladas)", "Volume (tonnes)")}</Label>
              <Input id="volume" inputMode="decimal" value={volume} onChange={(e) => setVolume(e.target.value)} placeholder="1250" className="mt-1.5 h-11" maxLength={16} />
              <FieldError>{erros.volume}</FieldError>
            </div>
          </div>
        </Secao>

        <Secao
          numero={3}
          titulo={tr("Vínculos", "Links")}
          descricao={tr("Quem transporta, armazena e compra. Só contas já aprovadas podem ser vinculadas; o importador precisa aceitar.", "Who hauls, stores and buys. Only approved accounts can be linked; the importer must accept.")}
        >
          {vinculos.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-background p-4 text-center text-sm text-muted-foreground">
              {tr("Nenhum vínculo ainda. Você também pode adicionar depois de criar o lote.", "No links yet. You can also add them after creating the batch.")}
            </p>
          ) : (
            <ul className="space-y-3">
              {vinculos.map((v, i) => (
                <li key={v.chave} className="rounded-xl border border-border bg-background p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {tr("Vínculo", "Link")} {i + 1}
                    </span>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setVinculos((l) => l.filter((x) => x.chave !== v.chave))}>
                      <Trash2 aria-hidden="true" />
                      {tr("Remover", "Remove")}
                    </Button>
                  </div>
                  <VinculoCampos valor={v} erro={erros.vinculos[v.chave]} onChange={(n) => setVinculos((l) => l.map((x) => (x.chave === n.chave ? n : x)))} />
                </li>
              ))}
            </ul>
          )}
          <Button type="button" variant="outline" className="mt-3" disabled={vinculos.length >= 20} onClick={() => setVinculos((l) => [...l, novoVinculo()])}>
            <Plus aria-hidden="true" />
            {tr("Adicionar vínculo", "Add link")}
          </Button>
        </Secao>

        {erroGeral ? (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {erroGeral}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button asChild type="button" variant="outline" size="lg">
            <Link to="/dashboard">{tr("Cancelar", "Cancel")}</Link>
          </Button>
          <Button type="submit" size="lg" disabled={criar.isPending}>
            {criar.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            {criar.isPending ? tr("Criando lote…", "Creating batch…") : tr("Criar lote", "Create batch")}
          </Button>
        </div>
      </form>

      <FazendaDialog aberto={dialogFazenda} onOpenChange={setDialogFazenda} userId={me.userId} onCriada={(id) => { setFazendaId(id); setTalhaoId(""); }} />
      {fazenda ? (
        <TalhaoDialog aberto={dialogTalhao} onOpenChange={setDialogTalhao} fazendaId={fazenda.id} fazendaNome={fazenda.nome} userId={me.userId} onCriado={setTalhaoId} />
      ) : null}
    </>
  );
}
