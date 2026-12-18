import type { Database } from "@/integrations/supabase/types";

type E = Database["public"]["Enums"];
export type AppRole = E["app_role"];
export type LoteStatus = E["lote_status"];
export type QrStatus = E["qr_status"];
export type AccountStatus = E["account_status"];
export type AceiteStatus = E["aceite_status"];
export type VinculoStatus = E["vinculo_status"];
export type PapelVinculo = Exclude<AppRole, "admin" | "produtor">;
export type PapelCadastro = Exclude<AppRole, "admin">;

type Par = { pt: string; en: string };

export const ROLE_LABEL: Record<AppRole, Par> = {
  produtor: { pt: "Produtor", en: "Producer" },
  transportador: { pt: "Transportador", en: "Carrier" },
  armazem: { pt: "Armazém", en: "Warehouse" },
  importador: { pt: "Importador", en: "Importer" },
  admin: { pt: "Admin", en: "Admin" },
};

export const ROLE_DESC: Record<PapelCadastro, Par> = {
  produtor: { pt: "Cria os lotes e vincula a cadeia", en: "Creates batches and links the chain" },
  transportador: { pt: "Leva a carga designada", en: "Hauls the assigned cargo" },
  armazem: { pt: "Recebe e guarda os lotes", en: "Receives and stores batches" },
  importador: { pt: "Compra e confere a origem", en: "Buys and checks the origin" },
};

export const LOTE_STATUS_LABEL: Record<LoteStatus, Par> = {
  criado: { pt: "Criado", en: "Created" },
  em_transporte: { pt: "Em transporte", en: "In transit" },
  armazenado: { pt: "Armazenado", en: "Stored" },
  embarcado: { pt: "Embarcado", en: "Shipped" },
  entregue: { pt: "Entregue", en: "Delivered" },
};

export const QR_STATUS_LABEL: Record<QrStatus, Par> = {
  rascunho: { pt: "QR em rascunho", en: "QR draft" },
  ativo: { pt: "QR ativo", en: "QR active" },
  encerrado: { pt: "QR encerrado", en: "QR closed" },
};

export const ACCOUNT_STATUS_LABEL: Record<AccountStatus, Par> = {
  pendente: { pt: "Pendente", en: "Pending" },
  aprovado: { pt: "Aprovada", en: "Approved" },
  rejeitado: { pt: "Rejeitada", en: "Rejected" },
};

export const ETAPA_PADRAO: Record<PapelVinculo, Par> = {
  transportador: { pt: "Transporte", en: "Transport" },
  armazem: { pt: "Armazenagem", en: "Storage" },
  importador: { pt: "Importação", en: "Import" },
};
