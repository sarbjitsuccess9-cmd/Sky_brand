import "server-only";
import { exec, one, query } from "@/lib/db";
import { DISCLAIMER } from "./types";

/** Admin-editable switches in `sky_books_config`. */
export async function getConfig(key: string, fallback = ""): Promise<string> {
  const r = await one<{ cfg_value: string }>("SELECT cfg_value FROM sky_books_config WHERE cfg_key = ?", [key]).catch(() => null);
  return r ? r.cfg_value : fallback;
}
export async function getConfigNumber(key: string, fallback: number): Promise<number> {
  const n = Number(await getConfig(key, String(fallback)));
  return Number.isFinite(n) ? n : fallback;
}
export async function setConfig(key: string, value: string) {
  await exec("INSERT INTO sky_books_config (cfg_key, cfg_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE cfg_value = VALUES(cfg_value)", [key, value.slice(0, 500)]);
}
export async function allConfig() {
  return query<{ cfg_key: string; cfg_value: string; note: string | null }>("SELECT cfg_key, cfg_value, note FROM sky_books_config ORDER BY cfg_key");
}
export const getDisclaimer = () => getConfig("disclaimer", DISCLAIMER);
