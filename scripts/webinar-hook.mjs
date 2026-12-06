// Node loader hook so scripts can import the app's TypeScript (Node 22.18+ strips types): maps "@/x" → src/x.ts,
// adds .ts to extension-less relative imports and stubs the "server-only" marker package and next/headers (no request in a script).
import path from "node:path";
import { pathToFileURL } from "node:url";
import { existsSync } from "node:fs";

const src = path.resolve(import.meta.dirname, "..", "src");
const tryFile = (p) => [p + ".ts", p + ".tsx", path.join(p, "index.ts")].find((f) => existsSync(f));

export async function resolve(specifier, context, next) {
  if (specifier === "server-only") return { url: "data:text/javascript,export{}", shortCircuit: true };
  if (specifier === "next/headers") return { url: "data:text/javascript,export const headers=async()=>new Headers();export const cookies=async()=>({get(){},set(){},delete(){}})", shortCircuit: true };
  if (specifier.startsWith("@/")) {
    const f = tryFile(path.join(src, specifier.slice(2)));
    if (f) return { url: pathToFileURL(f).href, shortCircuit: true };
  }
  if (specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier) && context.parentURL?.startsWith("file:")) {
    const f = tryFile(path.resolve(path.dirname(new URL(context.parentURL).pathname), specifier));
    if (f) return { url: pathToFileURL(f).href, shortCircuit: true };
  }
  return next(specifier, context);
}
