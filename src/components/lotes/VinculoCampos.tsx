import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useI18n } from "@/lib/i18n";
import { ETAPA_PADRAO, ROLE_LABEL, type PapelVinculo } from "@/lib/labels";

export type VinculoForm = { chave: string; papel: PapelVinculo; identificador: string; etapa: string };

export const PAPEIS_VINCULO: PapelVinculo[] = ["transportador", "armazem", "importador"];

export function novoVinculo(papel: PapelVinculo = "transportador"): VinculoForm {
  return { chave: crypto.randomUUID(), papel, identificador: "", etapa: "" };
}

export function identificadorValido(valor: string): boolean {
  const v = valor.trim();
  if (v.includes("@")) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 255;
  return v.replace(/[^0-9A-Za-z]/g, "").length >= 5 && v.length <= 60;
}

export function VinculoCampos({ valor, onChange, erro }: { valor: VinculoForm; onChange: (v: VinculoForm) => void; erro?: string | undefined }) {
  const { tr } = useI18n();
  const id = valor.chave;
  return (
    <div className="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)_minmax(0,1fr)]">
      <div>
        <Label htmlFor={`papel-${id}`}>{tr("Papel", "Role")}</Label>
        <Select value={valor.papel} onValueChange={(p) => onChange({ ...valor, papel: p as PapelVinculo })}>
          <SelectTrigger id={`papel-${id}`} className="mt-1.5 h-11 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PAPEIS_VINCULO.map((p) => (
              <SelectItem key={p} value={p}>
                {tr(ROLE_LABEL[p].pt, ROLE_LABEL[p].en)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="min-w-0">
        <Label htmlFor={`ident-${id}`}>{tr("E-mail ou CNPJ", "Email or tax ID")}</Label>
        <Input
          id={`ident-${id}`}
          value={valor.identificador}
          onChange={(e) => onChange({ ...valor, identificador: e.target.value })}
          placeholder={tr("contato@empresa.com", "contact@company.com")}
          className="mt-1.5 h-11"
          maxLength={255}
          aria-invalid={erro ? true : undefined}
        />
        {erro ? (
          <p role="alert" className="mt-1 text-xs font-medium text-destructive">
            {erro}
          </p>
        ) : null}
      </div>
      <div className="min-w-0">
        <Label htmlFor={`etapa-${id}`}>{tr("Etapa (opcional)", "Stage (optional)")}</Label>
        <Input
          id={`etapa-${id}`}
          value={valor.etapa}
          onChange={(e) => onChange({ ...valor, etapa: e.target.value })}
          placeholder={tr(ETAPA_PADRAO[valor.papel].pt, ETAPA_PADRAO[valor.papel].en)}
          className="mt-1.5 h-11"
          maxLength={80}
        />
      </div>
    </div>
  );
}
