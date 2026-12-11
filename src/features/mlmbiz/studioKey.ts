import "server-only";
import { timingSafeEqual } from "node:crypto";

/**
 * The "upload your own plan file" studio is a hidden tool: it only shows when the page is opened with ?key=<this value>
 * (e.g. /engine/mlm?key=spearnitway). Change it by setting MLM_STUDIO_KEY in the environment.
 */
const STUDIO_KEY = process.env.MLM_STUDIO_KEY || "spearnitway";

export function studioKeyOk(given: string | string[] | undefined | null): boolean {
  const v = Array.isArray(given) ? given[0] : given;
  if (!v) return false;
  const a = Buffer.from(v);
  const b = Buffer.from(STUDIO_KEY);
  return a.length === b.length && timingSafeEqual(a, b);
}
