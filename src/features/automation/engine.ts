import "server-only";
import { exec, one, query } from "@/lib/db";
import { flag } from "@/features/admin/flags";
import type { ActionDef, ConditionSet, RuleRow } from "./catalog";
import { evaluate, matchPattern, render, safeJson, type CondResult, type EventCtx } from "./conditions";
import { HANDLERS, type ActionCtx, type ActionOut, type RunMode } from "./registry";
import { fanOutEvent } from "./webhooks";

/**
 * RULES ENGINE. emitEvent() → recordEvent() stores the event (sky_auto_events) and schedules processEvent() a moment later, outside the caller's
 * request path. processEvent() claims the row, runs every matching enabled rule in priority order, fans the event out to subscribed webhook
 * endpoints and marks it processed. A crash leaves the row `failed`/`pending`; the scheduler's "events.retry" job picks it up (3 attempts).
 * Rules never throw into anything: each action is isolated; the run is logged in sky_automation_runs.
 */
export type ActorT = { role: string; id: number } | null;
const MAX_PAYLOAD = 20_000;
const MAX_ACTIONS = 12;
const MAX_RULES_PER_EVENT = 30;

function clampPayload(p: Record<string, unknown>): string {
  let json = "{}";
  try {
    json = JSON.stringify(p ?? {});
  } catch {
    return "{}";
  }
  return json.length > MAX_PAYLOAD ? JSON.stringify({ truncated: true, size: json.length }) : json;
}

export async function recordEvent(type: string, payload: Record<string, unknown>, actor: ActorT): Promise<number | null> {
  const r = await exec("INSERT INTO sky_auto_events (type, payload, actor_role, actor_id) VALUES (?,?,?,?)", [type.slice(0, 80), clampPayload(payload), actor?.role?.slice(0, 20) ?? null, actor?.id ?? null]);
  const id = r.insertId;
  // Process outside the caller's request: never block, never throw.
  setTimeout(() => void processEvent(id).catch(() => undefined), 40);
  return id;
}

let rulesCache: { at: number; rules: RuleRow[] } | null = null;
export const clearRulesCache = () => {
  rulesCache = null;
};
async function enabledRules(): Promise<RuleRow[]> {
  if (rulesCache && Date.now() - rulesCache.at < 5000) return rulesCache.rules;
  const rules = await query<RuleRow>("SELECT * FROM sky_automation_rules WHERE enabled = 1 ORDER BY priority, id");
  rulesCache = { at: Date.now(), rules };
  return rules;
}

const inFlight = new Set<string>(); // once-key guard inside this process

export type StepReport = { type: string; status: ActionOut["status"] | "skipped"; message: string };
export type RuleReport = { ruleId: number; ruleName: string; matched: boolean; skippedReason?: string; condition: CondResult; steps: StepReport[]; status: "ok" | "error" | "skipped"; ms: number };

export type RuleLike = { id: number; name: string; actions: ActionDef[]; conditions: ConditionSet | null; once_key: string | null; max_per_hour: number | null };
export const toRuleLike = (r: RuleRow): RuleLike => ({ id: r.id, name: r.name, actions: safeJson<ActionDef[]>(r.actions, []), conditions: safeJson<ConditionSet | null>(r.conditions, null), once_key: r.once_key, max_per_hour: r.max_per_hour });

/** Runs one rule's actions (from `startAt`). `mode`: live (logged), test (real, to the tester only, logged as `test`), dry (nothing changes, nothing logged). */
export async function runRule(rule: RuleLike, ev: EventCtx, o: { eventId: number | null; mode: RunMode; testStaffId?: number | null; startAt?: number; vars?: Record<string, unknown>; skipConditions?: boolean }): Promise<RuleReport> {
  const t0 = Date.now();
  const condition = o.skipConditions ? { pass: true, checks: [] } : evaluate(rule.conditions, ev);
  const base = { ruleId: rule.id, ruleName: rule.name, condition, steps: [] as StepReport[] };
  if (!condition.pass) return { ...base, matched: false, status: "skipped", ms: Date.now() - t0 };

  const live = o.mode === "live";
  const onceValue = rule.once_key && !o.startAt ? render(rule.once_key, ev).trim().slice(0, 190) : "";
  const logRun = async (status: "ok" | "error" | "skipped" | "test", steps: StepReport[], error: string | null, once: string | null) => {
    if (o.mode === "dry" || !rule.id) return;
    await exec("INSERT INTO sky_automation_runs (rule_id, event_id, event_type, status, result, error, once_value, duration_ms) VALUES (?,?,?,?,?,?,?,?)", [rule.id, o.eventId, ev.type.slice(0, 80), status, JSON.stringify(steps).slice(0, 60_000), error?.slice(0, 480) ?? null, once, Date.now() - t0]).catch(() => undefined);
  };

  if (live && onceValue) {
    const lock = `${rule.id}:${onceValue}`;
    const seen = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_automation_runs WHERE rule_id = ? AND once_value = ? AND status IN ('ok','error')", [rule.id, onceValue]).catch(() => null);
    if (inFlight.has(lock) || Number(seen?.n) > 0) {
      const step = { type: "once", status: "skipped" as const, message: `Already ran for “${onceValue}”` };
      await logRun("skipped", [step], null, onceValue);
      return { ...base, matched: true, skippedReason: step.message, steps: [step], status: "skipped", ms: Date.now() - t0 };
    }
    inFlight.add(lock);
    setTimeout(() => inFlight.delete(lock), 15_000);
  }
  if (live && rule.max_per_hour) {
    const n = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_automation_runs WHERE rule_id = ? AND status IN ('ok','error') AND created_at > NOW() - INTERVAL 1 HOUR", [rule.id]).catch(() => null);
    if (Number(n?.n) >= rule.max_per_hour) {
      const step = { type: "throttle", status: "skipped" as const, message: `Limit of ${rule.max_per_hour} per hour reached` };
      await logRun("skipped", [step], null, null);
      return { ...base, matched: true, skippedReason: step.message, steps: [step], status: "skipped", ms: Date.now() - t0 };
    }
  }

  const ctx: ActionCtx = { event: ev, eventId: o.eventId, ruleId: rule.id, vars: { ...(o.vars ?? {}) }, mode: o.mode, testStaffId: o.testStaffId ?? null };
  const steps: StepReport[] = [];
  let anyError = false;
  const list = rule.actions.slice(0, MAX_ACTIONS);
  for (let i = o.startAt ?? 0; i < list.length; i++) {
    const a = list[i]!;
    const h = HANDLERS[a.type];
    if (!h) {
      steps.push({ type: a.type, status: "error", message: "Unknown action type" });
      anyError = true;
      continue;
    }
    let out: ActionOut;
    try {
      out = await h(ctx, a.params ?? {});
    } catch (e) {
      out = { status: "error", message: `Failed: ${String((e as Error)?.message ?? e).slice(0, 200)}` };
    }
    if (out.status === "error") anyError = true;
    if (out.status === "wait") {
      if (live && i + 1 < list.length) {
        await exec("INSERT INTO sky_automation_scheduled (rule_id, event_id, resume_index, vars, run_at) VALUES (?,?,?,?, NOW() + INTERVAL ? MINUTE)", [rule.id, o.eventId, i + 1, JSON.stringify(ctx.vars), out.waitMinutes ?? 1]);
        steps.push({ type: a.type, status: "ok", message: out.message });
        break;
      }
      steps.push({ type: a.type, status: "ok", message: live ? "Nothing after the wait, so nothing to resume" : `${o.mode === "dry" ? "Would wait" : "(test) Skipping the wait of"} ${out.waitMinutes} min and continuing` });
      continue;
    }
    steps.push({ type: a.type, status: out.status, message: out.message });
  }
  const status = anyError ? "error" : "ok";
  {
    await logRun(live ? status : "test", steps, anyError ? steps.filter((s) => s.status === "error").map((s) => s.message).join("; ") : null, onceValue || null);
    if (live) await exec("UPDATE sky_automation_rules SET run_count = run_count + 1, last_run_at = NOW() WHERE id = ?", [rule.id]).catch(() => undefined);
  }
  return { ...base, matched: true, steps, status, ms: Date.now() - t0 };
}

export async function processEvent(id: number): Promise<void> {
  const claimed = await exec("UPDATE sky_auto_events SET status = 'processing', attempts = attempts + 1 WHERE id = ? AND status IN ('pending','failed')", [id]);
  if (!claimed.affectedRows) return;
  const row = await one<{ id: number; type: string; payload: string | null; actor_role: string | null; actor_id: number | null; created_at: string }>("SELECT id, type, payload, actor_role, actor_id, created_at FROM sky_auto_events WHERE id = ?", [id]);
  if (!row) return;
  try {
    const ev: EventCtx = { type: row.type, payload: safeJson<Record<string, unknown>>(row.payload, {}), actor: row.actor_role && row.actor_id ? { role: row.actor_role, id: row.actor_id } : null, at: new Date() };
    let matched = 0;
    if (await flag("automation_rules", true)) {
      const rules = (await enabledRules()).filter((r) => matchPattern(r.event_pattern, ev.type)).slice(0, MAX_RULES_PER_EVENT);
      for (const r of rules) {
        const rep = await runRule(toRuleLike(r), ev, { eventId: row.id, mode: "live" }).catch(() => null);
        if (rep?.matched) matched++;
      }
    }
    await fanOutEvent(row.id, ev.type, ev.payload, ev.actor).catch(() => 0);
    await exec("UPDATE sky_auto_events SET status = 'processed', matched = ?, processed_at = NOW(), error = NULL WHERE id = ?", [matched, id]);
  } catch (e) {
    await exec("UPDATE sky_auto_events SET status = 'failed', error = ? WHERE id = ?", [String((e as Error)?.message ?? e).slice(0, 480), id]).catch(() => undefined);
  }
}

/** Scheduler job: re-run events that were left pending/failed (server restart, crash) — at most 3 attempts. */
export async function retryStuckEvents(limit = 50): Promise<number> {
  await exec("UPDATE sky_auto_events SET status = 'failed' WHERE status = 'processing' AND created_at < NOW() - INTERVAL 5 MINUTE");
  const rows = await query<{ id: number }>("SELECT id FROM sky_auto_events WHERE status IN ('pending','failed') AND attempts < 3 AND created_at < NOW() - INTERVAL 1 MINUTE ORDER BY id LIMIT ?", [limit]);
  for (const r of rows) await processEvent(r.id);
  return rows.length;
}

/** Scheduler job: continue rules that were paused by a `delay` step. */
export async function resumeScheduled(limit = 50): Promise<number> {
  const due = await query<{ id: number; rule_id: number; event_id: number | null; resume_index: number; vars: string | null }>("SELECT id, rule_id, event_id, resume_index, vars FROM sky_automation_scheduled WHERE status = 'waiting' AND run_at <= NOW() ORDER BY run_at LIMIT ?", [limit]);
  let n = 0;
  for (const d of due) {
    const claimed = await exec("UPDATE sky_automation_scheduled SET status = 'done' WHERE id = ? AND status = 'waiting'", [d.id]);
    if (!claimed.affectedRows) continue;
    const rule = await one<RuleRow>("SELECT * FROM sky_automation_rules WHERE id = ?", [d.rule_id]);
    const evRow = d.event_id ? await one<{ type: string; payload: string | null; actor_role: string | null; actor_id: number | null }>("SELECT type, payload, actor_role, actor_id FROM sky_auto_events WHERE id = ?", [d.event_id]) : null;
    if (!rule || !rule.enabled || !evRow) continue;
    const ev: EventCtx = { type: evRow.type, payload: safeJson(evRow.payload, {}), actor: evRow.actor_role && evRow.actor_id ? { role: evRow.actor_role, id: evRow.actor_id } : null };
    await runRule(toRuleLike(rule), ev, { eventId: d.event_id, mode: "live", startAt: d.resume_index, vars: safeJson(d.vars, {}), skipConditions: true }).catch(() => undefined);
    n++;
  }
  return n;
}

/** Admin "test fire": evaluates a rule definition (saved or being edited) against a sample payload. */
export async function testFire(def: { id?: number; name: string; event_pattern: string; conditions: ConditionSet | null; actions: ActionDef[]; once_key?: string | null }, eventType: string, payload: Record<string, unknown>, o: { live: boolean; staffId: number }): Promise<{ patternMatches: boolean; report: RuleReport }> {
  const ev: EventCtx = { type: eventType, payload, actor: null, at: new Date() };
  const rule: RuleLike = { id: def.id ?? 0, name: def.name || "Untitled rule", actions: def.actions, conditions: def.conditions, once_key: null, max_per_hour: null };
  const patternMatches = matchPattern(def.event_pattern || "*", eventType);
  const report = await runRule(rule, ev, { eventId: null, mode: o.live ? "test" : "dry", testStaffId: o.staffId });
  return { patternMatches, report };
}
