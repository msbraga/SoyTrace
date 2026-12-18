import { useI18n, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function LanguageToggle({ onChange, className }: { onChange?: (lang: Lang) => void; className?: string }) {
  const { lang, setLang, tr } = useI18n();
  const opcoes: { valor: Lang; rotulo: string; nome: string }[] = [
    { valor: "pt", rotulo: "PT", nome: "Português" },
    { valor: "en", rotulo: "EN", nome: "English" },
  ];
  return (
    <div
      role="group"
      aria-label={tr("Idioma", "Language")}
      className={cn("inline-flex rounded-full border border-border bg-card p-0.5 text-xs font-semibold", className)}
    >
      {opcoes.map((o) => (
        <button
          key={o.valor}
          type="button"
          aria-pressed={lang === o.valor}
          aria-label={o.nome}
          onClick={() => {
            setLang(o.valor);
            onChange?.(o.valor);
          }}
          className={cn(
            "rounded-full px-2.5 py-1 transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
            lang === o.valor ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.rotulo}
        </button>
      ))}
    </div>
  );
}
