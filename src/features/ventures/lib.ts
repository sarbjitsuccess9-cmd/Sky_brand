// Client-safe helpers for Future ventures, the guided console and the automation intake (no "server-only": the wizard and console import it).

export const STATUS_LABEL: Record<string, string> = { concept: "Concept", roadmap: "Roadmap", available: "Available to plan" };
export const STATUS_NOTE: Record<string, string> = {
  concept: "An idea we are studying. We can scope it with you, but there is no finished Sky-run service yet.",
  roadmap: "Planned. Partners are being lined up; we can design and test a first small version with you.",
  available: "We can scope and plan this with you today, with approved suppliers and partners.",
};
export const STATUS_TONE: Record<string, "warn" | "brand" | "ok"> = { concept: "warn", roadmap: "brand", available: "ok" };
export const AUTO_LABEL: Record<string, string> = { manual: "By hand", assisted: "Software-assisted", automated: "Automated", autonomous: "Runs itself" };
export const AUTO_LEVEL: Record<string, number> = { manual: 1, assisted: 2, automated: 3, autonomous: 4 };
export const INFRA_LABEL: Record<string, string> = { equipment: "Equipment", software: "Software", space: "Space", utility: "Power & utilities", people: "People" };
export const REQUEST_STATUS_TONE: Record<string, "warn" | "ok" | "muted"> = { pending: "warn", approved: "ok", declined: "muted" };
export const PIPELINE = ["new", "specialist", "proposal", "won", "lost"] as const;
export const BRIEF_STATUSES = ["new", "reviewing", "specialist", "proposal", "won", "lost", "parked"] as const;
export const BUDGETS = [
  { key: "5_10l", label: "₹5–10 lakh" },
  { key: "10_20l", label: "₹10–20 lakh" },
  { key: "20_30l", label: "₹20–30 lakh" },
  { key: "above_30l", label: "Above ₹30 lakh" },
  { key: "not_sure", label: "Not sure yet" },
];
export const TIMELINES = [
  { key: "asap", label: "As soon as possible" },
  { key: "quarter", label: "Within three months" },
  { key: "six_months", label: "Within six months" },
  { key: "exploring", label: "Just exploring" },
];
export const HONEST_NOTE = "Ideas on this page are labelled Concept, Roadmap or Available. Capability bands, timelines and costs are planning ranges for scoping a project, not promises of results or earnings. Rules and approvals differ by place, so verify locally.";

export function parseJson<T>(s: unknown, fallback: T): T {
  if (typeof s !== "string" || !s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

/** "value | Label" per line (guides) */
export type Opt = { v: string; l: string };
export function parseOptions(text: string | null | undefined): Opt[] {
  return String(text ?? "").split("\n").map((x) => x.trim()).filter(Boolean).map((line) => {
    const [v, ...rest] = line.split("|").map((p) => p.trim());
    return { v: v ?? "", l: rest.join(" | ") || v || "" };
  }).filter((o) => o.v);
}

/** "value | Label | points | venture-slug,venture-slug" per line (automation) */
export type AOpt = Opt & { pts: number; go: string[] };
export function parseAutoOptions(text: string | null | undefined): AOpt[] {
  return String(text ?? "").split("\n").map((x) => x.trim()).filter(Boolean).map((line) => {
    const p = line.split("|").map((x) => x.trim());
    return { v: p[0] ?? "", l: p[1] || p[0] || "", pts: Number(p[2]) || 0, go: (p[3] ?? "").split(",").map((s) => s.trim()).filter(Boolean) };
  }).filter((o) => o.v);
}

export type AnswerMap = Record<string, string | string[] | undefined>;

/** "key=value": true when that answer equals (or, for multi answers, includes) the value. Empty expression = always shown. */
export function showIf(expr: string | null | undefined, answers: AnswerMap): boolean {
  const e = String(expr ?? "").trim();
  if (!e) return true;
  const i = e.indexOf("=");
  if (i < 1) return true;
  const key = e.slice(0, i).trim();
  const want = e.slice(i + 1).trim();
  const a = answers[key];
  if (Array.isArray(a)) return a.includes(want);
  return String(a ?? "") === want;
}

export type Rule = { min?: number; max?: number; pattern?: RegExp };
export function parseRule(text: string | null | undefined): Rule {
  const r: Rule = {};
  for (const part of String(text ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i < 1) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k === "min" && v !== "" && Number.isFinite(Number(v))) r.min = Number(v);
    if (k === "max" && v !== "" && Number.isFinite(Number(v))) r.max = Number(v);
    if (k === "pattern" && v) {
      try {
        r.pattern = new RegExp(v);
      } catch {
        /* a bad pattern written in admin is ignored, never thrown */
      }
    }
  }
  return r;
}

export type GuideQuestion = { q_key: string; label: string; say?: string | null; help?: string | null; type: string; options?: string | null; required: number | boolean; rule_text?: string | null; show_if?: string | null };

/** Returns a plain-sentence problem or null. Used by the console (live) and re-run on the server (never trusted). */
export function validateAnswer(q: GuideQuestion, raw: string | string[] | undefined): string | null {
  const empty = raw === undefined || (Array.isArray(raw) ? raw.length === 0 : String(raw).trim() === "");
  if (empty) return q.required ? `${q.label} is needed.` : null;
  const rule = parseRule(q.rule_text);
  const val = Array.isArray(raw) ? raw.join(",") : String(raw).trim();
  if (q.type === "number") {
    const n = Number(val);
    if (!Number.isFinite(n)) return `${q.label} should be a number.`;
    if (rule.min !== undefined && n < rule.min) return `${q.label} should be at least ${rule.min}.`;
    if (rule.max !== undefined && n > rule.max) return `${q.label} should be at most ${rule.max}.`;
  } else {
    if (rule.min !== undefined && val.length < rule.min) return `${q.label} is a little short.`;
    if (rule.max !== undefined && val.length > rule.max) return `${q.label} is too long.`;
  }
  if (q.type === "phone" && !/^[0-9+\-\s]{10,15}$/.test(val)) return `${q.label} should be a phone number.`;
  if (q.type === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(val)) return `${q.label} should be an e-mail address.`;
  if (rule.pattern && !rule.pattern.test(val)) return `${q.label} does not look right.`;
  if ((q.type === "choice" || q.type === "multi") && q.options) {
    const allowed = new Set(parseOptions(q.options).map((o) => o.v));
    const vals = Array.isArray(raw) ? raw : [val];
    if (vals.some((v) => !allowed.has(v))) return `${q.label} has an option that is not in the list.`;
  }
  return null;
}

export type EscRule = { q: string; op: "eq" | "in" | "gte" | "lte" | "contains"; v: string; note: string };
export function triggeredEscalations(rules: EscRule[], answers: AnswerMap): EscRule[] {
  return rules.filter((r) => {
    const a = answers[r.q];
    if (a === undefined || a === "" || (Array.isArray(a) && a.length === 0)) return false;
    const s = Array.isArray(a) ? a.join(",") : String(a);
    switch (r.op) {
      case "eq": return s === r.v;
      case "in": return r.v.split(",").map((x) => x.trim()).includes(s);
      case "gte": return Number(s) >= Number(r.v);
      case "lte": return Number(s) <= Number(r.v);
      case "contains": return s.toLowerCase().includes(r.v.toLowerCase());
      default: return false;
    }
  });
}

/* ── Automation brief scoring ─────────────────────────────────────────────────────────────── */
export type AutoQuestion = { id?: number; sector: string; grp: string; q_key: string; label: string; help?: string | null; type: string; options?: string | null; show_if?: string | null; sort_order?: number };
export type ScoreResult = { score: number; tier: "strong" | "good" | "start"; suggestions: { slug: string; weight: number }[]; byGroup: Record<string, { label: string; value: string }[]> };
export const TIER_LABEL: Record<string, string> = { strong: "Strong fit", good: "Good fit", start: "Start small" };

/** Score = share of the points available on the questions that were shown and answered. Multi answers cap at their three biggest options. */
export function scoreAutomation(questions: AutoQuestion[], answers: AnswerMap): ScoreResult {
  let got = 0;
  let max = 0;
  const sugg = new Map<string, number>();
  const byGroup: ScoreResult["byGroup"] = {};
  for (const q of questions) {
    if (!showIf(q.show_if, answers)) continue;
    const a = answers[q.q_key];
    const picked = Array.isArray(a) ? a : a ? [a] : [];
    const opts = parseAutoOptions(q.options);
    if (q.type === "text" || q.type === "textarea" || q.type === "number") {
      if (picked[0]) (byGroup[q.grp] ??= []).push({ label: q.label, value: String(picked[0]).slice(0, 400) });
      continue;
    }
    const pts = opts.map((o) => o.pts).sort((x, y) => y - x);
    const qMax = q.type === "multi" ? pts.slice(0, 3).reduce((s, n) => s + n, 0) : pts[0] ?? 0;
    if (qMax > 0 && picked.length) {
      const sum = opts.filter((o) => picked.includes(o.v)).reduce((s, o) => s + o.pts, 0);
      got += Math.min(sum, qMax);
    }
    if (qMax > 0) max += qMax;
    const chosen = opts.filter((o) => picked.includes(o.v));
    if (chosen.length) (byGroup[q.grp] ??= []).push({ label: q.label, value: chosen.map((o) => o.l).join(", ") });
    for (const o of chosen) for (const slug of o.go) sugg.set(slug, (sugg.get(slug) ?? 0) + Math.max(1, o.pts));
  }
  const score = max ? Math.round((got / max) * 100) : 0;
  const tier = score >= 70 ? "strong" : score >= 40 ? "good" : "start";
  return { score, tier, suggestions: [...sugg.entries()].map(([slug, weight]) => ({ slug, weight })).sort((a, b) => b.weight - a.weight), byGroup };
}

export const GROUP_LABEL: Record<string, string> = { processes: "How work gets done today", pain: "What hurts", volume: "How much flows through", systems: "Tools and people", goal: "What you want" };

/** Admin text areas: "a | b | c" per line → arrays (and back). */
export const splitLines = (t: string) => t.split("\n").map((l) => l.trim()).filter(Boolean);
export const cols = (line: string, n: number) => {
  const p = line.split("|").map((x) => x.trim());
  while (p.length < n) p.push("");
  return p;
};
