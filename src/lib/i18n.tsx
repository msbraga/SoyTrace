import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Lang = "pt" | "en";
const CHAVE = "soytrace.lang";

type I18n = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  /** Texto nas duas línguas, lado a lado no ponto de uso. */
  tr: (pt: string, en: string) => string;
  locale: string;
};

const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("pt");

  useEffect(() => {
    try {
      const salvo = window.localStorage.getItem(CHAVE);
      if (salvo === "en" || salvo === "pt") setLangState(salvo);
    } catch {
      // armazenamento indisponível: mantém português
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === "pt" ? "pt-BR" : "en";
  }, [lang]);

  const setLang = useCallback((novo: Lang) => {
    setLangState(novo);
    try {
      window.localStorage.setItem(CHAVE, novo);
    } catch {
      // sem persistência
    }
  }, []);

  const value = useMemo<I18n>(
    () => ({
      lang,
      setLang,
      tr: (pt, en) => (lang === "pt" ? pt : en),
      locale: lang === "pt" ? "pt-BR" : "en-US",
    }),
    [lang, setLang],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useI18n fora do I18nProvider");
  return ctx;
}

export function formatarToneladas(valor: number, locale: string): string {
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(valor)} t`;
}

export function formatarData(iso: string, locale: string, comHora = false): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, comHora ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" }).format(d);
}
