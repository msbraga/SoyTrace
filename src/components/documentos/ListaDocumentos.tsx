import { useState } from "react";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Download, Eye, FileText, History, Upload } from "lucide-react";
import { toast } from "sonner";
import { documentosQuery } from "@/lib/queries";
import {
  TIPOS_DOCUMENTO,
  statusDocumento,
  diasParaVencer,
  tipoLabel,
  type Documento,
  type DocFiltros,
} from "@/lib/documentos";
import { obterDocumento } from "@/lib/documentos.functions";
import { formatarData, useI18n } from "@/lib/i18n";
import { mensagemErro } from "@/lib/errors";
import { supabase } from "@/integrations/supabase/client";
import type { AppRole } from "@/lib/labels";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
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
import { Visualizador, type ArquivoAberto } from "./Visualizador";
import { UploadDocumento } from "./UploadDocumento";

export function ListaDocumentos({
  filtros,
  mudarFiltros,
  lotes,
  userId,
  role,
  fixo = false,
}: {
  filtros: DocFiltros;
  mudarFiltros: (f: DocFiltros) => void;
  lotes: { id: string; codigo: string; produtor_id: string }[];
  userId: string;
  role: AppRole | null;
  fixo?: boolean;
}) {
  const { tr, locale } = useI18n();
  const { data } = useSuspenseQuery(documentosQuery(filtros));
  const qc = useQueryClient();
  const [upload, setUpload] = useState(false);
  const [aberto, setAberto] = useState<ArquivoAberto | null>(null);
  const obter = useServerFn(obterDocumento);
  const meus = lotes.filter((l) => l.produtor_id === userId);
  const atualizar = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["documentos"] }),
      qc.invalidateQueries({ queryKey: ["lote"] }),
      qc.invalidateQueries({ queryKey: ["lotes"] }),
      qc.invalidateQueries({ queryKey: ["auditoria"] }),
    ]);
  const acessar = useMutation({
    mutationFn: async ({ d, download }: { d: Documento; download: boolean }) => {
      const r = await obter({ data: { id: d.id, acao: download ? "download" : "visualizacao" } });
      if (download) {
        window.location.assign(r.url);
        return;
      }
      const arquivo = await fetch(r.url);
      if (!arquivo.ok) throw new Error("ARQUIVO_INDISPONIVEL");
      setAberto({ nome: r.nome, mime: r.mime, blob: await arquivo.blob(), area: d.area_ha });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["auditoria"] });
    },
    onError: (e) => toast.error(mensagemErro(e, tr)),
  });
  const alterar = useMutation({
    mutationFn: async ({ id, oficial }: { id: string; oficial: boolean }) => {
      const r = await supabase.rpc(oficial ? "definir_area_oficial" : "excluir_documento", {
        _documento_id: id,
      });
      if (r.error) throw r.error;
    },
    onSuccess: async () => {
      await atualizar();
      toast.success(tr("Documento atualizado.", "Document updated."));
    },
    onError: (e) => toast.error(mensagemErro(e, tr)),
  });
  const set = (f: DocFiltros) => mudarFiltros({ ...filtros, ...f, pagina: f.pagina ?? 1 });
  const selectClass =
    "mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm";
  return (
    <section
      aria-label={tr("Lista de documentos", "Document list")}
      className="rounded-2xl border border-border bg-card p-4 shadow-card sm:p-6"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div>
          <h2 className="text-lg font-semibold">{tr("Documentos do lote", "Batch documents")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {tr(
              "Arquivos privados, com versões e validade.",
              "Private files with versions and expiry dates.",
            )}
          </p>
        </div>
        {role === "produtor" && meus.length ? (
          <Button variant="cta" onClick={() => setUpload(true)}>
            <Upload className="size-4" aria-hidden />
            <span>{tr("Enviar documento", "Upload document")}</span>
          </Button>
        ) : null}
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {!fixo ? (
          <div>
            <Label htmlFor="filtro-lote">{tr("Lote", "Batch")}</Label>
            <select
              id="filtro-lote"
              className={selectClass}
              value={filtros.lote ?? ""}
              onChange={(e) => set({ lote: e.target.value })}
            >
              <option value="">{tr("Todos os lotes", "All batches")}</option>
              {lotes.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.codigo}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        <div>
          <Label htmlFor="filtro-tipo">{tr("Tipo", "Type")}</Label>
          <select
            id="filtro-tipo"
            className={selectClass}
            value={filtros.tipo ?? ""}
            onChange={(e) => set({ tipo: e.target.value })}
          >
            <option value="">{tr("Todos os tipos", "All types")}</option>
            {Object.entries(TIPOS_DOCUMENTO).map(([k, v]) => (
              <option key={k} value={k}>
                {tr(v.pt, v.en)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="filtro-status">{tr("Status", "Status")}</Label>
          <select
            id="filtro-status"
            className={selectClass}
            value={filtros.status ?? ""}
            onChange={(e) => set({ status: e.target.value })}
          >
            <option value="">{tr("Todos (com histórico)", "All (including history)")}</option>
            <option value="vigente">{tr("Vigente", "Current")}</option>
            <option value="a_vencer">{tr("Vence em até 30 dias", "Expires within 30 days")}</option>
            <option value="vencido">{tr("Vencido", "Expired")}</option>
            <option value="historico">{tr("Histórico", "History")}</option>
            <option value="excluido">{tr("Excluído", "Deleted")}</option>
          </select>
        </div>
        <div>
          <Label htmlFor="filtro-de">{tr("Vencimento de", "Expiry from")}</Label>
          <Input
            id="filtro-de"
            type="date"
            className="mt-1.5 h-11"
            value={filtros.de ?? ""}
            onChange={(e) => set({ de: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="filtro-ate">{tr("Vencimento até", "Expiry through")}</Label>
          <Input
            id="filtro-ate"
            type="date"
            className="mt-1.5 h-11"
            value={filtros.ate ?? ""}
            onChange={(e) => set({ ate: e.target.value })}
          />
        </div>
      </div>
      {data.documentos.length ? (
        <ul className="mt-5 divide-y divide-border">
          {data.documentos.map((d) => {
            const status = statusDocumento(d);
            const dono = meus.some((l) => l.id === d.lote_id);
            const labels = {
              vigente: tr("Vigente", "Current"),
              historico: tr("Histórico", "History"),
              excluido: tr("Excluído", "Deleted"),
              vencido: tr("Vencido", "Expired"),
              a_vencer: tr(
                `Vence em ${diasParaVencer(d.validade ?? "")} dias`,
                `Expires in ${diasParaVencer(d.validade ?? "")} days`,
              ),
            };
            return (
              <li key={d.id} className="py-4" data-testid={`documento-${d.tipo}-v${d.versao}`}>
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <FileText className="size-4 shrink-0 text-primary" aria-hidden />
                      <h3 className="text-sm font-semibold">
                        {tipoLabel(d.tipo, tr)}
                        {d.titulo ? ` · ${d.titulo}` : ""}
                      </h3>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-xs">v{d.versao}</span>
                      <span
                        className={
                          status === "vencido"
                            ? "rounded-full bg-destructive/10 px-2 py-0.5 text-xs text-destructive"
                            : "rounded-full bg-warning-soft px-2 py-0.5 text-xs text-warning-ink"
                        }
                      >
                        {labels[status]}
                      </span>
                      {d.oficial ? (
                        <span className="rounded-full bg-leaf/15 px-2 py-0.5 text-xs font-semibold text-primary">
                          {tr("Área oficial", "Official area")}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-2 break-all text-sm">{d.nome_arquivo}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      <Link
                        to="/lotes/$loteId"
                        params={{ loteId: d.lote_id }}
                        className="font-mono font-semibold text-primary"
                      >
                        {d.codigo}
                      </Link>{" "}
                      · {(d.tamanho_bytes / 1048576).toFixed(2)} MB ·{" "}
                      {formatarData(d.enviado_em, locale)}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {tr("Vencimento:", "Expiry:")}{" "}
                      {d.validade
                        ? formatarData(d.validade + "T12:00:00", locale)
                        : tr("Sem vencimento", "No expiry")}
                      {d.area_ha
                        ? ` · ${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(d.area_ha)} ha`
                        : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-start gap-2">
                    {!d.excluido_em ? (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={acessar.isPending}
                          onClick={() => acessar.mutate({ d, download: false })}
                        >
                          <Eye className="size-4" aria-hidden />
                          {tr("Abrir", "Open")}
                        </Button>
                        {role !== "transportador" ? (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={acessar.isPending}
                            onClick={() => acessar.mutate({ d, download: true })}
                          >
                            <Download className="size-4" aria-hidden />
                            {tr("Baixar", "Download")}
                          </Button>
                        ) : null}
                        {dono && d.tipo === "area_declarada" && !d.oficial ? (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={alterar.isPending}
                            onClick={() => alterar.mutate({ id: d.id, oficial: true })}
                          >
                            {tr("Marcar oficial", "Set as official")}
                          </Button>
                        ) : null}
                        {dono ? (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="outline" size="sm" disabled={alterar.isPending}>
                                {tr("Excluir", "Delete")}
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>
                                  {tr("Excluir esta versão?", "Delete this version?")}
                                </AlertDialogTitle>
                                <AlertDialogDescription>
                                  {tr(
                                    "A exclusão é lógica: o histórico permanece. Se for obrigatório, o QR volta a rascunho até regularizar a documentação.",
                                    "This is a soft deletion: history remains. If required, the QR returns to draft until documentation is complete.",
                                  )}
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>{tr("Cancelar", "Cancel")}</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => alterar.mutate({ id: d.id, oficial: false })}
                                >
                                  {tr("Confirmar exclusão", "Confirm deletion")}
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        ) : null}
                      </>
                    ) : null}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        set({ lote: d.lote_id, tipo: d.tipo, status: "", de: "", ate: "" })
                      }
                    >
                      <History className="size-4" aria-hidden />
                      {tr("Versões", "Versions")}
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="py-12 text-center">
          <FileText className="mx-auto size-8 text-muted-foreground" aria-hidden />
          <h3 className="mt-3 font-semibold">
            {tr("Nenhum documento encontrado", "No documents found")}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {tr(
              "Envie um documento ou ajuste os filtros.",
              "Upload a document or adjust the filters.",
            )}
          </p>
        </div>
      )}
      {acessar.isPending ? (
        <p role="status" className="text-sm text-primary">
          {tr("Abrindo documento…", "Opening document…")}
        </p>
      ) : null}
      <div className="mt-4 flex items-center justify-between gap-2">
        <Button
          variant="outline"
          disabled={(filtros.pagina ?? 1) <= 1}
          onClick={() => set({ pagina: (filtros.pagina ?? 1) - 1 })}
        >
          {tr("Anterior", "Previous")}
        </Button>
        <span className="text-sm">
          {tr("Página", "Page")} {filtros.pagina ?? 1}
        </span>
        <Button
          variant="outline"
          disabled={!data.mais}
          onClick={() => set({ pagina: (filtros.pagina ?? 1) + 1 })}
        >
          {tr("Próxima", "Next")}
        </Button>
      </div>
      {role === "transportador" ? (
        <p className="mt-4 text-xs text-muted-foreground">
          {tr(
            "Seu papel permite abrir os documentos na tela, sem botão de baixar.",
            "Your role allows viewing documents on screen without a download button.",
          )}
        </p>
      ) : null}
      {upload ? (
        <UploadDocumento
          lotes={meus}
          loteInicial={filtros.lote ?? ""}
          fechar={() => setUpload(false)}
        />
      ) : null}
      <Visualizador arquivo={aberto} fechar={() => setAberto(null)} />
    </section>
  );
}
