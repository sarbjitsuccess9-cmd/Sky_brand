// Pure helpers (no I/O): event-pattern matching, condition evaluation, {{template}} rendering. Safe to unit test and to import anywhere.
import type { ConditionSet } from "./catalog";

export type EventCtx = { type: string; payload: Record<string, unknown>; actor: { role: string; id: number } | null; at?: Date };

/** `order.*`, `*.created`, `*`, comma lists ("chat.*, enquiry.created"). Case-insensitive. */
export function matchPattern(pattern: string, type: string): boolean {
  return pattern
    .split(",")
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean)
    .some((p) => {
      if (p === "*") return true;
      const re = new RegExp(`^${p.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);
      return re.test(type.toLowerCase());
    });
}

const SAFE_KEY = /^[a-zA-Z0-9_\-]+$/;
/** Reads "payload.order.total", "actor.role", "type", "time.hour", "time.weekday" from an event. */
export function getPath(ev: EventCtx, path: string): unknown {
  const parts = path.trim().split(".").filter(Boolean);
  if (!parts.length) return undefined;
  const [head, ...rest] = parts;
  const at = ev.at ?? new Date();
  let cur: unknown;
  if (head === "type") cur = ev.type;
  else if (head === "payload") cur = ev.payload;
  else if (head === "actor") cur = ev.actor ?? {};
  else if (head === "time") cur = { hour: Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(at)), weekday: ({ Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 } as Record<string, number>)[new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "Asia/Kolkata" }).format(at)] };
  else return undefined;
  for (const k of rest) {
    if (!SAFE_KEY.test(k) || cur == null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[k];
  }
  return cur;
}

const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN);
const str = (v: unknown) => (v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));

export function compare(actual: unknown, op: string, expected: string | undefined): boolean {
  const exp = expected ?? "";
  switch (op) {
    case "exists": return actual !== undefined && actual !== null && actual !== "";
    case "not_exists": return actual === undefined || actual === null || actual === "";
    case "eq": return str(actual).toLowerCase() === exp.toLowerCase();
    case "neq": return str(actual).toLowerCase() !== exp.toLowerCase();
    case "gt": return num(actual) > num(exp);
    case "gte": return num(actual) >= num(exp);
    case "lt": return num(actual) < num(exp);
    case "lte": return num(actual) <= num(exp);
    case "contains": return str(actual).toLowerCase().includes(exp.toLowerCase());
    case "not_contains": return !str(actual).toLowerCase().includes(exp.toLowerCase());
    case "starts_with": return str(actual).toLowerCase().startsWith(exp.toLowerCase());
    case "in": return exp.split(",").map((s) => s.trim().toLowerCase()).includes(str(actual).toLowerCase());
    case "regex":
      try {
        return exp.length <= 120 && new RegExp(exp, "i").test(str(actual).slice(0, 2000));
      } catch {
        return false;
      }
    default: return false;
  }
}

export type CondResult = { pass: boolean; checks: { field: string; op: string; value?: string; actual: unknown; ok: boolean }[] };
export function evaluate(set: ConditionSet | null | undefined, ev: EventCtx): CondResult {
  const rules = set?.rules?.filter((r) => r.field) ?? [];
  if (!rules.length) return { pass: true, checks: [] };
  const checks = rules.map((r) => {
    const actual = getPath(ev, r.field);
    return { field: r.field, op: r.op, value: r.value, actual, ok: compare(actual, r.op, r.value) };
  });
  return { pass: set?.match === "any" ? checks.some((c) => c.ok) : checks.every((c) => c.ok), checks };
}

/** "Hello {{payload.name}}" → values from the event + `vars` (e.g. {{vars.assignedName}}). Unknown paths render as "". */
export function render(tpl: string | undefined | null, ev: EventCtx, vars: Record<string, unknown> = {}): string {
  if (!tpl) return "";
  return String(tpl).replace(/\{\{\s*([a-zA-Z0-9_.\-]+)\s*\}\}/g, (_, path: string) => {
    const v = path.startsWith("vars.") ? path.slice(5).split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), vars) : getPath(ev, path);
    return v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  });
}

export function safeJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
