"use client";

// Language support for the MLM builder, demo tree, test bench, examples, bill and member panel.
// t(key, params) falls back per key: chosen language -> English -> the key itself. Dictionaries live next to this file.
// Non-English dictionaries other than Hindi are best-effort: native review is recommended before launch.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Languages } from "lucide-react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { DICTS, renderMsgT, translate } from "./core";
import { COOKIE, LANGS, isLang, type Dict, type Lang } from "./lang";
import type { Msg } from "../engine/types";
export { COOKIE, LANGS, isLang, DICTS, translate, renderMsgT };
export type { Dict, Lang, Msg };
export type MsgLike = string | Msg;
type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (k: string, p?: Record<string, string | number>) => string; msg: (m: MsgLike) => string };
const C = createContext<Ctx>({ lang: "en", setLang: () => {}, t: (k, p) => translate("en", k, p), msg: (m) => renderMsgT("en", m) });
export const useT = () => useContext(C);

export function I18nProvider({ initial = "en", children, className }: { initial?: Lang; children: ReactNode; className?: string }) {
  const [lang, setL] = useState<Lang>(initial);
  // a saved browser choice wins over the server default (first visit without a cookie)
  useEffect(() => {
    try {
      const s = localStorage.getItem(COOKIE);
      if (isLang(s) && s !== initial) setL(s);
    } catch {}
  }, [initial]);
  const setLang = useCallback((l: Lang) => {
    setL(l);
    try { localStorage.setItem(COOKIE, l); } catch {}
    document.cookie = `${COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
  }, []);
  // load the Noto Sans script for the selected language only
  const font = LANGS.find((x) => x.code === lang)?.font ?? "";
  useEffect(() => {
    if (!font) return;
    const id = `mlb-font-${font.replace(/\s/g, "-")}`;
    if (document.getElementById(id)) return;
    const l = document.createElement("link");
    l.id = id;
    l.rel = "stylesheet";
    l.href = `https://fonts.googleapis.com/css2?family=${font.replace(/\s/g, "+")}:wght@400;600;800&display=swap`;
    document.head.appendChild(l);
  }, [font]);
  const value = useMemo<Ctx>(() => {
    const t = (k: string, p?: Record<string, string | number>) => translate(lang, k, p);
    return { lang, setLang, t, msg: (m) => renderMsgT(lang, m) };
  }, [lang, setLang]);
  return (
    <C.Provider value={value}>
      <div lang={lang} className={className} style={font ? { fontFamily: `"${font}", var(--font-inter), sans-serif` } : undefined}>{children}</div>
    </C.Provider>
  );
}

export function LanguagePicker({ className, refresh }: { className?: string; refresh?: boolean }) {
  const { lang, setLang, t } = useT();
  const router = useRouter();
  return (
    <label className={cn("flex min-h-11 items-center gap-2 rounded-full border border-line bg-white py-1 pl-3 pr-2 text-[13px] font-semibold", className)}>
      <Languages className="size-4 text-brand" aria-hidden />
      <span className="sr-only">{t("lang.label")}</span>
      <select value={lang} onChange={(e) => { if (isLang(e.target.value)) { setLang(e.target.value); if (refresh) setTimeout(() => router.refresh(), 50); } }} className="h-9 rounded-full bg-transparent pr-1 font-semibold outline-none" aria-label={t("lang.label")}>
        {LANGS.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}
      </select>
    </label>
  );
}
