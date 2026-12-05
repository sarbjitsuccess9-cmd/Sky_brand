// Lists the translation keys each language is missing (English is the source of truth; missing keys fall back to English at runtime).
// Usage: node scripts/mlmbiz-i18n-check.mjs [--keys]   (needs Node >= 22.18 for TypeScript type stripping)
import { pathToFileURL } from "node:url";
import path from "node:path";

const dir = path.resolve(import.meta.dirname, "../src/features/mlmbiz/i18n");
const langs = ["hi", "mr", "gu", "pa", "bn", "ta", "te", "kn", "ml"];
const load = async (c) => Object.values(await import(pathToFileURL(path.join(dir, `${c}.ts`)).href))[0];
const en = await load("en");
// engine messages: a language translates them with "msg.<key>" entries (English lives in engine/messages/en.ts)
const engEn = (await import(pathToFileURL(path.resolve(dir, "../engine/messages/en.ts")).href)).en;
for (const k of Object.keys(engEn)) en[`msg.${k}`] = engEn[k];
const keys = Object.keys(en);
const showKeys = process.argv.includes("--keys");
let bad = 0;
for (const c of langs) {
  const d = await load(c);
  const missing = keys.filter((k) => !(k in d));
  const extra = Object.keys(d).filter((k) => !(k in en));
  const params = keys.filter((k) => k in d && (en[k].match(/\{\w+\}/g) ?? []).sort().join() !== (d[k].match(/\{\w+\}/g) ?? []).sort().join());
  console.log(`${c}: ${keys.length - missing.length}/${keys.length} keys (${Math.round(((keys.length - missing.length) / keys.length) * 100)}%)${extra.length ? `, ${extra.length} unknown` : ""}${params.length ? `, ${params.length} with different {params}` : ""}`);
  if (extra.length) console.log("  unknown keys:", extra.join(", "));
  if (params.length) console.log("  param mismatch:", params.join(", "));
  if (showKeys && missing.length) console.log("  missing:", missing.join(", "));
  if (extra.length || params.length) bad++;
}
process.exit(bad ? 1 : 0);
