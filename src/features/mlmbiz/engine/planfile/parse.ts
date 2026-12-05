// Reads a SkyPlan file (JSON text or an already-parsed object), validates it and returns the engine Plan — or a list of problems, each with
// the exact path and a plain-language fix (as translatable Msgs plus English text).
import type { ZodIssue } from "zod";
import { M, renderMsg } from "../messages/en";
import { checkExpr, EXPR_VARS } from "../expr";
import { getPlugin } from "../plugins/registry";
import "../plugins/index";
import { validatePlanMsgs } from "../evaluate";
import type { Msg, Plan } from "../types";
import { skyPlanJsonSchema, skyPlanSchema, type SkyPlan } from "./schema";
import { toPlan } from "./toPlan";

export type PlanFileIssue = { path: string; code: string; message: Msg; fix: Msg; text: string; fixText: string; level: "error" | "warning" };
export type ParseResult = { ok: true; file: SkyPlan; plan: Plan; warnings: PlanFileIssue[] } | { ok: false; issues: PlanFileIssue[] };

const issue = (path: string, code: string, message: Msg, fix: Msg, level: "error" | "warning" = "error"): PlanFileIssue => ({ path: path || "(file)", code, message, fix, text: renderMsg(message), fixText: renderMsg(fix), level });
const fmtPath = (p: PropertyKey[]) => p.reduce<string>((s, k) => (typeof k === "number" ? `${s}[${k}]` : s ? `${s}.${String(k)}` : String(k)), "");

/** Comments: every key starting with "_" is dropped (at any depth) before validation. */
export function stripComments(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stripComments);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).filter(([k]) => !k.startsWith("_")).map(([k, x]) => [k, stripComments(x)]));
  return v;
}

let known: string[] | null = null;
const knownKeys = (): string[] => {
  if (known) return known;
  const set = new Set<string>();
  const walk = (n: unknown) => {
    if (!n || typeof n !== "object") return;
    const o = n as Record<string, unknown>;
    if (o.properties && typeof o.properties === "object") for (const [k, v] of Object.entries(o.properties as object)) { set.add(k); walk(v); }
    for (const v of Object.values(o)) if (v && typeof v === "object") walk(v);
  };
  walk(skyPlanJsonSchema());
  return (known = [...set]);
};
const lev = (a: string, b: string) => {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[]);
  for (let j = 1; j <= b.length; j++) dp[0]![j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length]![b.length]!;
};
const nearest = (k: string) => knownKeys().reduce((best, x) => (lev(k, x) < lev(k, best) ? x : best), knownKeys()[0] ?? k);

function fromZod(z: ZodIssue): PlanFileIssue[] {
  const path = fmtPath(z.path as PropertyKey[]);
  const i = z as ZodIssue & { expected?: string; values?: unknown[]; keys?: string[]; minimum?: number; maximum?: number; input?: unknown; format?: string };
  switch (z.code) {
    case "invalid_type": return [issue(path, "type", M("pf.err.type", { expected: String(i.expected), got: i.input === undefined ? "nothing" : Array.isArray(i.input) ? "a list" : typeof i.input }), M("pf.fix.type", { expected: String(i.expected) }))];
    case "unrecognized_keys": return (i.keys ?? []).map((k) => issue(path ? `${path}.${k}` : k, "unknown", M("pf.err.unknown", { key: k }), M("pf.fix.unknown", { near: nearest(k) })));
    case "invalid_value": return [issue(path, "enum", M("pf.err.enum", { values: (i.values ?? []).join(" | ") }), M("pf.fix.enum", { values: (i.values ?? []).join(" | ") }))];
    case "too_small": return [issue(path, "min", M("pf.err.min", { min: String(i.minimum) }), M("pf.fix.min", { min: String(i.minimum) }))];
    case "too_big": return [issue(path, "max", M("pf.err.max", { max: String(i.maximum) }), M("pf.fix.max", { max: String(i.maximum) }))];
    case "invalid_union": return [issue(path, "union", M("pf.err.union"), M("pf.fix.union"))];
    default: return [issue(path, "invalid", M("pf.err.invalid", { why: z.message }), M("pf.fix.invalid"))];
  }
}

function semantic(f: SkyPlan): PlanFileIssue[] {
  const out: PlanFileIssue[] = [];
  const ids = new Map<string, string>();
  const dup = (id: string, path: string) => { if (ids.has(id)) out.push(issue(path, "dup", M("pf.err.dup", { id, first: ids.get(id)! }), M("pf.fix.dup"))); else ids.set(id, path); };
  (f.offers ?? []).forEach((o, i) => dup(`offer:${o.id}`, `offers[${i}].id`));
  ids.clear();
  const offerIds = new Set((f.offers ?? []).map((o) => o.id));
  (f.payouts ?? []).forEach((p, i) => {
    if (!getPlugin(p.use)) out.push(issue(`payouts[${i}].use`, "plugin", M("pf.err.plugin", { use: p.use }), M("pf.fix.plugin", { list: "binary, unilevel, matrix, direct, spill, upline_levels, pool, …" })));
    if (p.id) dup(p.id, `payouts[${i}].id`);
  });
  (f.rules ?? []).forEach((r, i) => {
    const at = `rules[${i}]`;
    dup(r.id, `${at}.id`);
    const kinds = ["fixed", "pct", "table", "levels", "expr"].filter((k) => (r.amount as Record<string, unknown>)[k] !== undefined);
    if (kinds.length !== 1) out.push(issue(`${at}.amount`, "amount", M("pf.err.amount", { n: kinds.length }), M("pf.fix.amount")));
    if (r.amount.pct !== undefined && r.amount.of) { const e = ["price", "pv", "binaryValue", "bv", "cycle_pv", "group_pv"].includes(r.amount.of) ? null : checkExpr(r.amount.of); if (e) out.push(exprIssue(`${at}.amount.of`, e)); }
    for (const [path, src] of [[`${at}.if`, r.if], [`${at}.amount.expr`, r.amount.expr]] as const) if (src) { const e = checkExpr(src); if (e) out.push(exprIssue(path, e)); }
    for (const k of Object.keys(r.amount.table ?? {})) if (offerIds.size && !offerIds.has(k)) out.push(issue(`${at}.amount.table.${k}`, "offer", M("pf.err.offer", { id: k }), M("pf.fix.offer", { list: [...offerIds].join(", ") }), "warning"));
    for (const [j, k] of (r.products ?? []).entries()) if (offerIds.size && !offerIds.has(k)) out.push(issue(`${at}.products[${j}]`, "offer", M("pf.err.offer", { id: k }), M("pf.fix.offer", { list: [...offerIds].join(", ") }), "warning"));
    if (r.on === "milestone" && !r.milestone) out.push(issue(`${at}.milestone`, "need", M("pf.err.need", { key: "milestone", why: "on is milestone" }), M("pf.fix.need", { key: "milestone" })));
    if (r.on === "rank_up" && !r.rank) out.push(issue(`${at}.rank`, "need", M("pf.err.need", { key: "rank", why: "on is rank_up" }), M("pf.fix.need", { key: "rank" })));
  });
  if (f.volume?.basis === "expr") { if (!f.volume.expr) out.push(issue("volume.expr", "need", M("pf.err.need", { key: "expr", why: "basis is expr" }), M("pf.fix.need", { key: "expr" }))); else { const e = checkExpr(f.volume.expr); if (e) out.push(exprIssue("volume.expr", e)); } }
  if (f.volume && f.structure?.legs !== 2 && f.structure?.legs !== undefined) out.push(issue("volume", "legs", M("pf.err.volume_legs"), M("pf.fix.volume_legs")));
  if (f.volume && (f.payouts ?? []).some((p) => p.use === "binary")) out.push(issue("payouts", "twice", M("pf.err.binary_twice"), M("pf.fix.binary_twice")));
  const w = f.structure?.legWidth;
  if (w && typeof f.structure?.legs === "number" && w.length !== f.structure.legs) out.push(issue("structure.legWidth", "width", M("pf.err.width", { n: w.length, legs: f.structure.legs }), M("pf.fix.width", { legs: f.structure.legs })));
  return out;
}
const exprIssue = (path: string, e: ReturnType<typeof checkExpr> & object): PlanFileIssue => issue(path, "expr", M("pf.err.expr", { why: renderMsg(e.msg), at: e.pos }), M("pf.fix.expr", { vars: EXPR_VARS.slice(0, 8).join(", ") }));

/** Parse + validate. `input` is JSON text or a parsed object. YAML is not supported (JSON only). */
export function parsePlanFile(input: string | unknown): ParseResult {
  let raw: unknown = input;
  if (typeof input === "string") {
    try { raw = JSON.parse(input); } catch (e) {
      const m = /position (\d+)/.exec(String((e as Error).message));
      const upto = m ? input.slice(0, Number(m[1])) : "";
      return { ok: false, issues: [issue("(file)", "json", M("pf.err.json", { why: (e as Error).message.slice(0, 120), line: upto.split("\n").length, col: m ? upto.length - upto.lastIndexOf("\n") : 0 }), M("pf.fix.json"))] };
    }
  }
  const clean = stripComments(raw);
  const r = skyPlanSchema.safeParse(clean);
  if (!r.success) {
    const v = (clean as { skyplan?: unknown } | null)?.skyplan;
    const issues = r.error.issues.flatMap(fromZod);
    if (v !== 1 && !(clean && typeof clean === "object" && "skyplan" in (clean as object))) issues.unshift(issue("skyplan", "version", M("pf.err.version"), M("pf.fix.version")));
    return { ok: false, issues };
  }
  const sem = semantic(r.data);
  if (sem.some((x) => x.level === "error")) return { ok: false, issues: sem };
  const plan = toPlan(r.data);
  const planIssues = validatePlanMsgs(plan).map((m) => issue("(plan)", "plan", m, M("pf.fix.plan"), "error"));
  if (planIssues.length) return { ok: false, issues: [...sem, ...planIssues] };
  return { ok: true, file: r.data, plan, warnings: sem };
}
