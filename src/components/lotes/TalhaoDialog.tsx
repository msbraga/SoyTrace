import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Upload } from "lucide-react";
import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { toast } from "sonner";

import { FieldError } from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { mensagemErro } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { lerPoligono, type Anel } from "@/lib/validation";

const MAX_ARQUIVO = 20 * 1024 * 1024;
const TIPOS_DOC = ["application/pdf", "image/jpeg", "image/png"];

function Previa({ anel }: { anel: Anel }) {
  const xs = anel.map((p) => p[0]);
  const ys = anel.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const escala = 100 / Math.max(maxX - minX, maxY - minY, 1e-9);
  const pontos = anel.map((p) => `${((p[0] - minX) * escala + 10).toFixed(1)},${((maxY - p[1]) * escala + 10).toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 120 120" className="h-28 w-28 shrink-0 rounded-lg border border-border bg-background" aria-hidden="true">
      <polygon points={pontos} className="fill-leaf/30 stroke-primary" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

export function TalhaoDialog({
  aberto,
  onOpenChange,
  fazendaId,
  fazendaNome,
  userId,
  onCriado,
}: {
  aberto: boolean;
  onOpenChange: (v: boolean) => void;
  fazendaId: string;
  fazendaNome: string;
  userId: string;
  onCriado: (id: string) => void;
}) {
  const { tr, locale } = useI18n();
  const queryClient = useQueryClient();
  const [nome, setNome] = useState("");
  const [geo, setGeo] = useState("");
  const [area, setArea] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erros, setErros] = useState<{ nome?: string; geo?: string; area?: string; arquivo?: string }>({});

  const poligono = useMemo(() => (geo.trim() ? lerPoligono(geo) : null), [geo]);

  const erroGeo = (codigo: "json" | "tipo" | "coordenadas") =>
    codigo === "json"
      ? tr("O texto não é um GeoJSON válido.", "The text is not valid GeoJSON.")
      : codigo === "tipo"
        ? tr("Use um GeoJSON do tipo Polygon (ou Feature com Polygon).", "Use a GeoJSON Polygon (or a Feature with a Polygon).")
        : tr("As coordenadas precisam formar um anel fechado em [longitude, latitude].", "Coordinates must form a closed ring in [longitude, latitude].");

  async function lerArquivoGeo(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) {
      setErros((x) => ({ ...x, geo: tr("O arquivo GeoJSON deve ter até 2 MB.", "The GeoJSON file must be 2 MB or less.") }));
      return;
    }
    setGeo(await f.text());
  }

  const criar = useMutation({
    mutationFn: async () => {
      if (!poligono || !poligono.ok) throw new Error("POLIGONO");
      const areaNum = area.trim() ? Number(area.replace(",", ".")) : Number(poligono.areaHa.toFixed(2));
      let caminho: string | null = null;
      if (arquivo) {
        const seguro = arquivo.name.replace(/[^A-Za-z0-9._-]/g, "_").slice(-80);
        caminho = `${userId}/${crypto.randomUUID()}-${seguro}`;
        const up = await supabase.storage.from("origem").upload(caminho, arquivo, { contentType: arquivo.type, upsert: false });
        if (up.error) throw up.error;
      }
      const { data, error } = await supabase
        .from("talhoes")
        .insert({
          fazenda_id: fazendaId,
          nome: nome.trim(),
          poligono: poligono.poligono as unknown as Json,
          area_ha: areaNum,
          documento_origem_path: caminho,
        })
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: async (id) => {
      await queryClient.invalidateQueries({ queryKey: ["fazendas"] });
      toast.success(tr("Talhão cadastrado.", "Plot added."));
      setNome("");
      setGeo("");
      setArea("");
      setArquivo(null);
      onCriado(id);
      onOpenChange(false);
    },
    onError: (e) => toast.error(mensagemErro(e, tr)),
  });

  function enviar(e: FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    const novo: typeof erros = {};
    if (nome.trim().length < 2) novo.nome = tr("Informe o nome do talhão.", "Enter the plot name.");
    if (!poligono) novo.geo = tr("Cole ou envie o polígono do talhão em GeoJSON.", "Paste or upload the plot polygon as GeoJSON.");
    else if (!poligono.ok) novo.geo = erroGeo(poligono.erro);
    if (area.trim()) {
      const n = Number(area.replace(",", "."));
      if (!Number.isFinite(n) || n <= 0 || n > 10_000_000) novo.area = tr("Informe a área em hectares.", "Enter the area in hectares.");
    }
    if (arquivo && arquivo.size > MAX_ARQUIVO) novo.arquivo = tr("O documento deve ter até 20 MB.", "The document must be 20 MB or less.");
    else if (arquivo && !TIPOS_DOC.includes(arquivo.type)) novo.arquivo = tr("Envie um PDF, JPG ou PNG.", "Upload a PDF, JPG or PNG.");
    setErros(novo);
    if (Object.keys(novo).length === 0) criar.mutate();
  }

  const externo = poligono?.ok ? poligono.poligono.coordinates[0] : undefined;

  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr("Novo talhão", "New plot")}</DialogTitle>
          <DialogDescription>{tr(`Área de plantio dentro de ${fazendaNome}.`, `Planting area within ${fazendaNome}.`)}</DialogDescription>
        </DialogHeader>
        <form onSubmit={enviar} className="space-y-4" noValidate>
          <div>
            <Label htmlFor="tl-nome">{tr("Nome do talhão", "Plot name")}</Label>
            <Input id="tl-nome" value={nome} onChange={(e) => setNome(e.target.value)} className="mt-1.5 h-11" maxLength={120} />
            <FieldError>{erros.nome}</FieldError>
          </div>
          <div>
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="tl-geo">{tr("Polígono (GeoJSON)", "Polygon (GeoJSON)")}</Label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-leaf-ink underline-offset-4 hover:text-primary hover:underline">
                <Upload className="size-3.5" aria-hidden="true" />
                {tr("Enviar arquivo .geojson", "Upload .geojson file")}
                <input type="file" accept=".geojson,.json,application/geo+json,application/json" className="sr-only" onChange={(e) => void lerArquivoGeo(e)} />
              </label>
            </div>
            <Textarea
              id="tl-geo"
              value={geo}
              onChange={(e) => setGeo(e.target.value)}
              placeholder='{"type":"Polygon","coordinates":[[[-55.74,-12.53],[-55.71,-12.53],[-55.71,-12.55],[-55.74,-12.53]]]}'
              className="mt-1.5 min-h-24 font-mono text-xs"
              maxLength={400000}
            />
            <FieldError>{erros.geo ?? (poligono && !poligono.ok ? erroGeo(poligono.erro) : undefined)}</FieldError>
            {poligono?.ok && externo ? (
              <div className="mt-3 flex items-center gap-3 rounded-xl bg-accent p-3">
                <Previa anel={externo} />
                <p className="text-sm">
                  <span className="font-semibold text-primary">{tr("Polígono válido", "Valid polygon")}</span>
                  <br />
                  {tr("Área calculada:", "Calculated area:")}{" "}
                  <span className="font-semibold">{new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(poligono.areaHa)} ha</span>
                  <br />
                  <span className="text-muted-foreground">
                    {externo.length - 1} {tr("vértices", "vertices")}
                  </span>
                </p>
              </div>
            ) : null}
          </div>
          <div>
            <Label htmlFor="tl-area">{tr("Área em hectares (opcional)", "Area in hectares (optional)")}</Label>
            <Input id="tl-area" inputMode="decimal" value={area} onChange={(e) => setArea(e.target.value)} placeholder={tr("Usa a área calculada se ficar vazio", "Uses the calculated area if left empty")} className="mt-1.5 h-11" maxLength={14} />
            <FieldError>{erros.area}</FieldError>
          </div>
          <div>
            <Label htmlFor="tl-doc">{tr("Documento de origem (opcional)", "Origin document (optional)")}</Label>
            <Input id="tl-doc" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} className="mt-1.5 h-11 pt-2.5 text-sm" />
            <p className="mt-1 text-xs text-muted-foreground">{tr("PDF, JPG ou PNG de até 20 MB.", "PDF, JPG or PNG up to 20 MB.")}</p>
            <FieldError>{erros.arquivo}</FieldError>
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {tr("Cancelar", "Cancel")}
            </Button>
            <Button type="submit" disabled={criar.isPending}>
              {criar.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              {tr("Salvar talhão", "Save plot")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
