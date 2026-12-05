// Server-safe dictionary access (no React): used by the client provider and by server components such as the member panel.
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

import type { Dict, Lang } from "./lang";
export const DICTS: Record<Lang, Dict> = { en, hi, mr, gu, pa, bn, ta, te, kn, ml };

/** Structured engine message: a key plus parameters, rendered through the "msg.*" keys of the chosen dictionary (English from the engine). */
export type MsgLike = string | Msg;
const engineDicts: Partial<Record<Lang, Dict>> = {};
const engineDict = (lang: Lang): Dict => (engineDicts[lang] ??= Object.fromEntries(Object.entries(DICTS[lang]).filter(([k]) => k.startsWith("msg.")).map(([k, v]) => [k.slice(4), v])));
export const renderMsgT = (lang: Lang, m: MsgLike): string => (typeof m === "string" ? m : renderMsg(m, engineDict(lang)));

const fill = (s: string, p?: Record<string, string | number>) => (p ? s.replace(/\{(\w+)\}/g, (_, k) => (k in p ? String(p[k]) : `{${k}}`)) : s);
export function translate(lang: Lang, key: string, p?: Record<string, string | number>): string {
  return fill(DICTS[lang]?.[key] ?? en[key] ?? key, p);
}

