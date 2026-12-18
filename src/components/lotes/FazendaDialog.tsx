import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { FieldError } from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { mensagemErro } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { UFS } from "@/lib/paises";

export function FazendaDialog({ aberto, onOpenChange, userId, onCriada }: { aberto: boolean; onOpenChange: (v: boolean) => void; userId: string; onCriada: (id: string) => void }) {
  const { tr } = useI18n();
  const queryClient = useQueryClient();
  const [nome, setNome] = useState("");
  const [car, setCar] = useState("");
  const [municipio, setMunicipio] = useState("");
  const [uf, setUf] = useState("MT");
  const [erros, setErros] = useState<{ nome?: string; car?: string; municipio?: string }>({});

  const criar = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase
        .from("fazendas")
        .insert({ produtor_id: userId, nome: nome.trim(), numero_car: car.trim().toUpperCase(), municipio: municipio.trim(), uf })
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: async (id) => {
      await queryClient.invalidateQueries({ queryKey: ["fazendas"] });
      toast.success(tr("Fazenda cadastrada.", "Farm added."));
      setNome("");
      setCar("");
      setMunicipio("");
      onCriada(id);
      onOpenChange(false);
    },
    onError: (e) => toast.error(mensagemErro(e, tr)),
  });

  function enviar(e: FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    const novo: typeof erros = {};
    if (nome.trim().length < 2) novo.nome = tr("Informe o nome da fazenda.", "Enter the farm name.");
    if (car.trim().length < 8) novo.car = tr("Informe o número do CAR.", "Enter the CAR number.");
    if (municipio.trim().length < 2) novo.municipio = tr("Informe o município.", "Enter the municipality.");
    setErros(novo);
    if (Object.keys(novo).length === 0) criar.mutate();
  }

  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{tr("Nova fazenda", "New farm")}</DialogTitle>
          <DialogDescription>{tr("O número do CAR identifica o imóvel rural.", "The CAR number identifies the rural property.")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={enviar} className="space-y-4" noValidate>
          <div>
            <Label htmlFor="fz-nome">{tr("Nome da fazenda", "Farm name")}</Label>
            <Input id="fz-nome" value={nome} onChange={(e) => setNome(e.target.value)} className="mt-1.5 h-11" maxLength={120} />
            <FieldError>{erros.nome}</FieldError>
          </div>
          <div>
            <Label htmlFor="fz-car">{tr("Número do CAR", "CAR number")}</Label>
            <Input id="fz-car" value={car} onChange={(e) => setCar(e.target.value)} placeholder="MT-5107925-…" className="mt-1.5 h-11 font-mono text-sm" maxLength={60} />
            <FieldError>{erros.car}</FieldError>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
            <div>
              <Label htmlFor="fz-mun">{tr("Município", "Municipality")}</Label>
              <Input id="fz-mun" value={municipio} onChange={(e) => setMunicipio(e.target.value)} className="mt-1.5 h-11" maxLength={80} />
              <FieldError>{erros.municipio}</FieldError>
            </div>
            <div>
              <Label htmlFor="fz-uf">UF</Label>
              <Select value={uf} onValueChange={setUf}>
                <SelectTrigger id="fz-uf" className="mt-1.5 h-11 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {UFS.map((u) => (
                    <SelectItem key={u} value={u}>
                      {u}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {tr("Cancelar", "Cancel")}
            </Button>
            <Button type="submit" disabled={criar.isPending}>
              {criar.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              {tr("Salvar fazenda", "Save farm")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
