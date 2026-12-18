import { useSuspenseQuery } from "@tanstack/react-query";
import { auditoriaQuery } from "@/lib/queries";
import { ACOES_AUDITORIA } from "@/lib/documentos";
import { formatarData, useI18n } from "@/lib/i18n";
import { ROLE_LABEL } from "@/lib/labels";
import { Button } from "@/components/ui/button";

export function Auditoria({
  loteId,
  pagina,
  onPagina,
}: {
  loteId: string;
  pagina: number;
  onPagina: (p: number) => void;
}) {
  const { tr, locale } = useI18n();
  const { data } = useSuspenseQuery(auditoriaQuery(loteId, pagina));
  return (
    <section
      className="rounded-2xl border border-border bg-card p-4 sm:p-6"
      aria-label={tr("Log de auditoria", "Audit log")}
    >
      <h2 className="text-lg font-semibold">{tr("Log de auditoria", "Audit log")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {tr(
          "Registros imutáveis. Visualizações repetidas em até 30 minutos são agrupadas. Nenhum IP é guardado.",
          "Immutable records. Repeated views within 30 minutes are grouped. No IP addresses are stored.",
        )}
      </p>
      {data.entradas.length ? (
        <ol className="mt-5 divide-y divide-border">
          {data.entradas.map((e) => {
            const a = ACOES_AUDITORIA[e.acao];
            return (
              <li key={e.id} className="grid gap-1 py-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
                <div className="text-xs text-muted-foreground">
                  {formatarData(e.criado_em, locale, true)}
                  {e.quantidade > 1 ? (
                    <p className="mt-1 font-semibold text-primary">
                      {e.quantidade} {tr("visualizações", "views")} · {tr("até", "through")}{" "}
                      {formatarData(e.ultima_em, locale, true)}
                    </p>
                  ) : null}
                </div>
                <div className="min-w-0">
                  <p className="font-semibold">
                    {a ? tr(a.pt, a.en) : tr("Registro de atividade", "Activity record")}
                  </p>
                  <p className="break-words text-sm">{e.documento || "—"}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {e.papel
                      ? tr(ROLE_LABEL[e.papel].pt, ROLE_LABEL[e.papel].en)
                      : tr("Sistema / registro anterior", "System / earlier record")}{" "}
                    · {e.empresa || "—"}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {tr("Nenhuma atividade registrada.", "No activity recorded.")}
        </p>
      )}
      <div className="mt-4 flex items-center justify-between gap-2">
        <Button variant="outline" disabled={pagina <= 1} onClick={() => onPagina(pagina - 1)}>
          {tr("Anterior", "Previous")}
        </Button>
        <span className="text-sm">
          {tr("Página", "Page")} {pagina}
        </span>
        <Button variant="outline" disabled={!data.mais} onClick={() => onPagina(pagina + 1)}>
          {tr("Próxima", "Next")}
        </Button>
      </div>
    </section>
  );
}
