import "server-only";
import { cookies } from "next/headers";
import { translate } from "./core";
import { COOKIE, isLang, type Lang } from "./lang";

/** The language chosen in the cookie (English when none). For server components. */
export async function serverLang(): Promise<Lang> {
  const c = (await cookies()).get(COOKIE)?.value;
  return isLang(c) ? c : "en";
}
export async function serverT() {
  const lang = await serverLang();
  return { lang, t: (k: string, p?: Record<string, string | number>) => translate(lang, k, p) };
}
