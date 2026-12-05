"use client";

// Language support for the MLM builder, demo tree, test bench, examples, bill and member panel.
// t(key, params) falls back per key: chosen language -> English -> the key itself. Dictionaries live next to this file.
// Non-English dictionaries other than Hindi are best-effort: native review is recommended before launch.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Languages } from "lucide-react";
import { cn } from "@/lib/utils";
import { renderMsg } from "../engine/messages/en";
import type { Msg } from "../engine/types";
import { bn } from "./bn";
import { en } from "./en";
import { gu } from "./gu";
import { hi } from "./hi";
import { kn } from "./kn";
import { ml } from "./ml";
import { mr } from "./mr";
import { pa } from "./pa";
import { ta } from "./ta";
import { te } from "./te";

import { COOKIE, LANGS, isLang, type Dict, type Lang } from "./lang";
export { COOKIE, LANGS, isLang };
export type { Dict, Lang };
export const DICTS: Record<Lang, Dict> = { en, hi, mr, gu, pa, bn, ta, te, kn, ml };

/** Structured engine message: a key plus parameters, rendered through the "msg.*" keys of the chosen dictionary (English from the engine). */
export type { Msg };
export type MsgLike = string | Msg;
const engineDicts: Partial<Record<Lang, Dict>> = {};
const engineDict = (lang: Lang): Dict => (engineDicts[lang] ??= Object.fromEntries(Object.entries(DICTS[lang]).filter(([k]) => k.startsWith("msg.")).map(([k, v]) => [k.slice(4), v])));
export const renderMsgT = (lang: Lang, m: MsgLike): string => (typeof m === "string" ? m : renderMsg(m, engineDict(lang)));

const fill = (s: string, p?: Record<string, string | number>) => (p ? s.replace(/\{(\w+)\}/g, (_, k) => (k in p ? String(p[k]) : `{${k}}`)) : s);
export function translate(lang: Lang, key: string, p?: Record<string, string | number>): string {
  return fill(DICTS[lang]?.[key] ?? en[key] ?? key, p);
}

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

export function LanguagePicker({ className }: { className?: string }) {
  const { lang, setLang, t } = useT();
  return (
    <label className={cn("flex min-h-11 items-center gap-2 rounded-full border border-line bg-white py-1 pl-3 pr-2 text-[13px] font-semibold", className)}>
      <Languages className="size-4 text-brand" aria-hidden />
      <span className="sr-only">{t("lang.label")}</span>
      <select value={lang} onChange={(e) => isLang(e.target.value) && setLang(e.target.value)} className="h-9 rounded-full bg-transparent pr-1 font-semibold outline-none" aria-label={t("lang.label")}>
        {LANGS.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}
      </select>
    </label>
  );
}
