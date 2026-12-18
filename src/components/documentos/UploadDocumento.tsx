import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n";
import {
  TIPOS_DOCUMENTO,
  MIME_EXT,
  validarArquivo,
  extensao,
  type TipoDoc,
} from "@/lib/documentos";
import { finalizarDocumento } from "@/lib/documentos.functions";
import { mensagemErro } from "@/lib/errors";
import { supabase } from "@/integrations/supabase/client";

export function UploadDocumento({
  lotes,
  loteInicial,
  fechar,
}: {
  lotes: { id: string; codigo: string }[];
  loteInicial: string;
  fechar: () => void;
}) {
  const { tr } = useI18n();
  const [lote, setLote] = useState(loteInicial || lotes[0]?.id || "");
  const [tipo, setTipo] = useState<TipoDoc>("area_declarada");
  const [titulo, setTitulo] = useState("");
  const [validade, setValidade] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState("");
  const [etapa, setEtapa] = useState("");
  const finalizar = useServerFn(finalizarDocumento);
  const qc = useQueryClient();
  const enviar = useMutation({
    mutationFn: async () => {
      if (!arquivo || !lote) throw new Error("ARQUIVO_INVALIDO");
      validarArquivo(arquivo.name, arquivo.size, tipo);
      if (tipo === "outros" && !titulo.trim()) throw new Error("TIPO_DOCUMENTO_INVALIDO");
      setEtapa(tr("Validando arquivo…", "Validating file…"));
      if (tipo === "area_declarada") {
        const { lerGeoespacial } = await import("@/lib/geoespacial");
        await lerGeoespacial(await arquivo.arrayBuffer(), arquivo.name);
      }
      const nome = arquivo.name
        .normalize("NFKD")
        .replace(/[^\w.\-]/g, "_")
        .slice(-150);
      const path = `${lote}/${crypto.randomUUID()}/${nome}`;
      setEtapa(tr("Enviando arquivo…", "Uploading file…"));
      const mime = MIME_EXT[extensao(nome)] ?? "application/octet-stream";
      const r = await supabase.storage
        .from("documentos")
        .upload(path, new Blob([arquivo], { type: mime }), { contentType: mime, upsert: false });
      if (r.error) throw r.error;
      setEtapa(tr("Conferindo e registrando…", "Checking and registering…"));
      return finalizar({
        data: { loteId: lote, path, tipo, titulo: titulo.trim(), validade: validade || null },
      });
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["documentos"] }),
        qc.invalidateQueries({ queryKey: ["lote"] }),
        qc.invalidateQueries({ queryKey: ["lotes"] }),
        qc.invalidateQueries({ queryKey: ["auditoria"] }),
      ]);
      toast.success(
        tr(
          "Documento enviado. Versão e QR atualizados.",
          "Document uploaded. Version and QR updated.",
        ),
      );
      fechar();
    },
    onError: (e) => setErro(mensagemErro(e, tr)),
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    setErro("");
    enviar.mutate();
  }
  const classe = "mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm";
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !enviar.isPending) fechar();
      }}
    >
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto"
        onInteractOutside={(e) => {
          if (enviar.isPending) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>{tr("Enviar documento", "Upload document")}</DialogTitle>
          <DialogDescription>
            {tr(
              "Reenviar cria uma nova versão, sem apagar o histórico. Máximo de 20 MB por arquivo, inclusive ZIP.",
              "Uploading again creates a new version without erasing history. At most 20 MB per file, including ZIP.",
            )}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <Label htmlFor="upload-lote">{tr("Lote", "Batch")}</Label>
            <select
              id="upload-lote"
              className={classe}
              value={lote}
              onChange={(e) => setLote(e.target.value)}
              required
              disabled={enviar.isPending}
            >
              {lotes.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.codigo}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="upload-tipo">{tr("Tipo de documento", "Document type")}</Label>
            <select
              id="upload-tipo"
              className={classe}
              value={tipo}
              onChange={(e) => {
                setTipo(e.target.value as TipoDoc);
                setArquivo(null);
              }}
              disabled={enviar.isPending}
            >
              {Object.entries(TIPOS_DOCUMENTO).map(([k, v]) => (
                <option key={k} value={k}>
                  {tr(v.pt, v.en)}
                </option>
              ))}
            </select>
          </div>
          {tipo === "outros" ? (
            <div>
              <Label htmlFor="upload-titulo">{tr("Título", "Title")}</Label>
              <Input
                id="upload-titulo"
                maxLength={120}
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                required
                disabled={enviar.isPending}
              />
            </div>
          ) : null}
          <div>
            <Label htmlFor="upload-validade">
              {tr("Data de vencimento (opcional)", "Expiry date (optional)")}
            </Label>
            <Input
              id="upload-validade"
              type="date"
              value={validade}
              onChange={(e) => setValidade(e.target.value)}
              disabled={enviar.isPending}
            />
          </div>
          <div>
            <Label htmlFor="upload-arquivo">{tr("Arquivo", "File")}</Label>
            <Input
              key={tipo}
              id="upload-arquivo"
              type="file"
              accept={
                tipo === "area_declarada" ? ".geojson,.json,.kml,.zip" : ".pdf,.jpg,.jpeg,.png"
              }
              onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
              required
              disabled={enviar.isPending}
              className="mt-1.5 h-auto py-3"
            />
            <p className="mt-2 text-xs text-muted-foreground">
              {tipo === "area_declarada"
                ? tr(
                    "GeoJSON, KML ou shapefile ZIP. A nova área será oficial; você pode escolher outra versão depois. O talhão é compartilhado entre lotes.",
                    "GeoJSON, KML or shapefile ZIP. The new area becomes official; you can choose another version later. The plot is shared across batches.",
                  )
                : "PDF, JPG, PNG"}
            </p>
          </div>
          {erro ? (
            <p role="alert" className="text-sm text-destructive">
              {erro}
            </p>
          ) : null}
          {enviar.isPending ? (
            <p role="status" className="text-sm text-primary">
              {etapa}
            </p>
          ) : null}
          <Button
            type="submit"
            className="w-full"
            disabled={enviar.isPending || !arquivo || !lote}
          >
            {enviar.isPending ? tr("Enviando…", "Uploading…") : tr("Enviar", "Upload")}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
