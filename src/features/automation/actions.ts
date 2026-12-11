"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import type { ActionResult } from "@/features/admin/types";
import { actionSchema, type ActionDef, type ConditionSet, type RuleRow } from "./catalog";
import { clearRulesCache, testFire, type RuleReport } from "./engine";
import { runDueJobs } from "./jobs";
import { aiComplete, aiStatus } from "./ai";
import { AI_DEFAULTS, saveAiSetting, type AiSettingKey } from "./ai/settings";
import { PROVIDERS } from "./ai/types";
import { checkUrl, newSecret, sealSecret, sendToEndpoint, attemptDelivery } from "./webhooks";

// Admin → Automation writes. Every action: requirePermission("automation", edit|delete), validate, write, audit, revalidate.
const res = (ok: boolean, message: string): NonNullable<ActionResult> => ({ ok, message, ts: Date.now() });
const str = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string).trim() : "");
const log = (action: string, id: string | number | null, detail: string) => audit({ action, module: "automation", targetType: "automation", targetId: id, detail });
const PATH = "/admin/automation";
const done = (m: string) => {
  revalidatePath(PATH);
  return res(true, m);
};

/* ── Rules ────────────────────────────────────────────────────────────────────────────── */
export type RuleInput = { id?: number; name: string; description: string; enabled: boolean; event_pattern: string; match: "all" | "any"; conditions: { field: string; op: string; value?: string }[]; actions: ActionDef[]; priority: number; once_key: string; max_per_hour: number | null };

function cleanRule(i: RuleInput): { error?: string; conditions: ConditionSet | null; actions: ActionDef[] } {
  const bad = (error: string) => ({ error, conditions: null, actions: [] as ActionDef[] });
  if (!i.name.trim() || i.name.length > 160) return bad("Give the rule a name (up to 160 characters).");
  if (!/^[a-z0-9_.*,\s-]{1,120}$/i.test(i.event_pattern.trim())) return bad("“When” needs an event like order.paid, or a pattern like order.* (letters, dots and *).");
  if (!Array.isArray(i.actions) || !i.actions.length) return bad("Add at least one “Then” step.");
  if (i.actions.length > 12) return bad("A rule can have at most 12 steps.");
  const actions: ActionDef[] = [];
  for (const a of i.actions) {
    const sch = actionSchema(a.type);
    if (!sch) return bad(`Unknown step type “${a.type}”.`);
    const params: Record<string, unknown> = {};
    for (const f of sch.fields) {
      const raw = a.params?.[f.key];
      const v = raw == null ? "" : typeof raw === "number" ? raw : String(raw).slice(0, f.type === "textarea" ? 2000 : 400);
      if (v === "" ) {
        const shown = !f.showIf || f.showIf.in.includes(String(a.params?.[f.showIf.key] ?? ""));
        if (f.required && shown && a.type !== "webhook") return bad(`“${sch.label}”: please fill in “${f.label}”.`);
        if (f.required && shown && a.type === "webhook" && f.key === "endpoint_id") return bad("Pick a webhook endpoint (add one in the Webhooks tab first).");
        continue;
      }
      if (f.type === "select" && !(f.options ?? []).some((o) => o.value === String(v))) return bad(`“${sch.label}”: “${f.label}” has an unknown choice.`);
      params[f.key] = f.type === "number" ? Number(v) : v;
    }
    actions.push({ type: a.type, params });
  }
  const rules = (i.conditions ?? []).filter((c) => c.field?.trim()).slice(0, 12).map((c) => ({ field: c.field.trim().slice(0, 80), op: c.op, ...(c.value !== undefined && c.value !== "" ? { value: String(c.value).slice(0, 200) } : {}) }));
  return { conditions: rules.length ? { match: i.match === "any" ? "any" : "all", rules } : null, actions };
}

export async function saveRuleAction(input: RuleInput): Promise<NonNullable<ActionResult> & { id?: number }> {
  const s = await requirePermission("automation", "edit");
  const c = cleanRule(input);
  if (c.error) return res(false, c.error);
  const vals = [input.name.trim(), input.description.trim().slice(0, 500) || null, input.enabled ? 1 : 0, input.event_pattern.trim().toLowerCase(), c.conditions ? JSON.stringify(c.conditions) : null, JSON.stringify(c.actions), Math.max(1, Math.min(9999, Math.round(input.priority) || 100)), input.once_key.trim().slice(0, 200) || null, input.max_per_hour && input.max_per_hour > 0 ? Math.round(input.max_per_hour) : null];
  let id = input.id ?? 0;
  if (id) {
    const before = await one<RuleRow>("SELECT * FROM sky_automation_rules WHERE id = ?", [id]);
    if (!before) return res(false, "That rule no longer exists.");
    await exec("UPDATE sky_automation_rules SET name=?, description=?, enabled=?, event_pattern=?, conditions=?, actions=?, priority=?, once_key=?, max_per_hour=? WHERE id = ?", [...vals, id]);
  } else {
    id = (await exec("INSERT INTO sky_automation_rules (name, description, enabled, event_pattern, conditions, actions, priority, once_key, max_per_hour, created_by) VALUES (?,?,?,?,?,?,?,?,?,?)", [...vals, s.uid])).insertId;
  }
  clearRulesCache();
  await log(input.id ? "automation.rule.update" : "automation.rule.create", id, `${input.name.trim()} (${input.enabled ? "on" : "off"})`);
  revalidatePath(PATH);
  return { ...res(true, input.id ? "Rule saved." : "Rule created."), id };
}

export async function toggleRuleAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("automation", "edit");
  const id = Number(str(fd, "id"));
  const on = str(fd, "enabled") === "1";
  const r = await one<{ name: string }>("SELECT name FROM sky_automation_rules WHERE id = ?", [id]);
  if (!r) return res(false, "That rule no longer exists.");
  await exec("UPDATE sky_automation_rules SET enabled = ? WHERE id = ?", [on ? 1 : 0, id]);
  clearRulesCache();
  await log("automation.rule.toggle", id, `${r.name}: ${on ? "ON" : "OFF"}`);
  return done(`“${r.name}” is now ${on ? "on" : "off"}.`);
}

export async function deleteRuleAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("automation", "delete");
  const id = Number(str(fd, "id"));
  const r = await one<{ name: string }>("SELECT name FROM sky_automation_rules WHERE id = ?", [id]);
  if (!r) return res(false, "That rule no longer exists.");
  await exec("DELETE FROM sky_automation_rules WHERE id = ?", [id]);
  await exec("DELETE FROM sky_automation_scheduled WHERE rule_id = ?", [id]);
  clearRulesCache();
  await log("automation.rule.delete", id, r.name);
  return done(`Deleted “${r.name}”.`);
}

export async function duplicateRuleAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("automation", "edit");
  const id = Number(str(fd, "id"));
  const r = await one<RuleRow>("SELECT * FROM sky_automation_rules WHERE id = ?", [id]);
  if (!r) return res(false, "That rule no longer exists.");
  const n = await exec("INSERT INTO sky_automation_rules (name, description, enabled, event_pattern, conditions, actions, priority, once_key, max_per_hour, created_by) VALUES (?,?,0,?,?,?,?,?,?,?)", [`${r.name} (copy)`.slice(0, 160), r.description, r.event_pattern, r.conditions, r.actions, r.priority, r.once_key, r.max_per_hour, s.uid]);
  clearRulesCache();
  await log("automation.rule.duplicate", n.insertId, `Copy of #${id}`);
  return done("Copied — the copy is switched off until you turn it on.");
}

export type TestResult = { ok: boolean; message: string; patternMatches?: boolean; report?: RuleReport };
/** Test-fire: dry (default, nothing changes) or live-to-me (notifications/e-mails go only to the signed-in staff member). */
export async function testFireAction(input: RuleInput, eventType: string, payloadJson: string, live: boolean): Promise<TestResult> {
  const s = await requirePermission("automation", "edit");
  const c = cleanRule({ ...input, name: input.name || "Test" });
  if (c.error) return { ok: false, message: c.error };
  let payload: Record<string, unknown>;
  try {
    const parsed = JSON.parse(payloadJson || "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("x");
    payload = parsed as Record<string, unknown>;
  } catch {
    return { ok: false, message: "The sample payload is not valid JSON." };
  }
  if (!/^[a-z][a-z0-9_.]{1,79}$/.test(eventType)) return { ok: false, message: "Use an event name like order.paid for the test." };
  const { patternMatches, report } = await testFire({ id: input.id, name: input.name || "Untitled rule", event_pattern: input.event_pattern, conditions: c.conditions, actions: c.actions }, eventType, payload, { live, staffId: s.uid });
  if (live) await log("automation.rule.test", input.id ?? null, `Live test of “${input.name}” on ${eventType}`);
  return { ok: true, message: "", patternMatches, report };
}

/* ── Webhooks ─────────────────────────────────────────────────────────────────────────── */
export type EndpointResult = NonNullable<ActionResult> & { secret?: string };
export async function saveEndpointAction(_p: unknown, fd: FormData): Promise<EndpointResult | undefined> {
  const s = await requirePermission("automation", "edit");
  const id = Number(str(fd, "id")) || 0;
  const name = str(fd, "name").slice(0, 120);
  const url = str(fd, "url").slice(0, 500);
  const pattern = str(fd, "event_pattern").toLowerCase().replace(/[^a-z0-9_.*,\s-]/g, "").slice(0, 200);
  if (name.length < 2) return res(false, "Give the endpoint a name.");
  const bad = await checkUrl(url);
  if (bad) return res(false, bad);
  if (id) {
    await exec("UPDATE sky_webhook_endpoints SET name = ?, url = ?, event_pattern = ?, enabled = ? WHERE id = ?", [name, url, pattern, fd.get("enabled") ? 1 : 0, id]);
    await log("automation.webhook.update", id, name);
    return done("Endpoint saved.");
  }
  const secret = newSecret();
  const r = await exec("INSERT INTO sky_webhook_endpoints (name, url, secret_enc, event_pattern, enabled, created_by) VALUES (?,?,?,?,1,?)", [name, url, sealSecret(secret), pattern, s.uid]);
  await log("automation.webhook.create", r.insertId, name);
  revalidatePath(PATH);
  return { ...res(true, "Endpoint added. Copy the signing secret now — it is shown only once."), secret };
}

export async function rotateSecretAction(_p: unknown, fd: FormData): Promise<EndpointResult | undefined> {
  await requirePermission("automation", "edit");
  const id = Number(str(fd, "id"));
  if (!(await one("SELECT id FROM sky_webhook_endpoints WHERE id = ?", [id]))) return res(false, "That endpoint no longer exists.");
  const secret = newSecret();
  await exec("UPDATE sky_webhook_endpoints SET secret_enc = ? WHERE id = ?", [sealSecret(secret), id]);
  await log("automation.webhook.rotate", id, "Signing secret replaced");
  revalidatePath(PATH);
  return { ...res(true, "New secret created. Copy it now — the old one stops working immediately."), secret };
}

export async function deleteEndpointAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("automation", "delete");
  const id = Number(str(fd, "id"));
  const e = await one<{ name: string }>("SELECT name FROM sky_webhook_endpoints WHERE id = ?", [id]);
  if (!e) return res(false, "That endpoint no longer exists.");
  await exec("DELETE FROM sky_webhook_endpoints WHERE id = ?", [id]);
  await exec("DELETE FROM sky_webhook_deliveries WHERE endpoint_id = ?", [id]);
  await log("automation.webhook.delete", id, e.name);
  return done(`Deleted “${e.name}”.`);
}

export async function testEndpointAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("automation", "edit");
  const id = Number(str(fd, "id"));
  const e = await one<{ name: string }>("SELECT name FROM sky_webhook_endpoints WHERE id = ?", [id]);
  if (!e) return res(false, "That endpoint no longer exists.");
  const r = await sendToEndpoint(id, "webhook.test", { id: `evt_test_${Date.now()}`, type: "webhook.test", created: new Date().toISOString(), actor: { role: "admin", id: s.uid }, data: { message: "Hello from Sky Brand — your endpoint is connected." } }, { test: true });
  revalidatePath(PATH);
  return r.result?.ok ? res(true, `“${e.name}” answered ${r.result.status} in ${r.result.ms} ms.`) : res(false, `“${e.name}” did not accept the test: ${r.result?.error ?? "unknown"}.`);
}

export async function resendDeliveryAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("automation", "edit");
  const id = Number(str(fd, "id"));
  await exec("UPDATE sky_webhook_deliveries SET status = 'failed', attempts = LEAST(attempts, 4) WHERE id = ? AND status IN ('failed','dead')", [id]);
  const r = await attemptDelivery(id);
  await log("automation.webhook.resend", id, r.ok ? "delivered" : r.error ?? "failed");
  return r.ok ? done(`Delivered (${r.status}).`) : (revalidatePath(PATH), res(false, `Still failing: ${r.error ?? "no answer"}.`));
}

/* ── AI ───────────────────────────────────────────────────────────────────────────────── */
export async function saveAiSettingsAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("automation", "edit");
  const provider = str(fd, "provider");
  if (!(PROVIDERS as readonly string[]).includes(provider)) return res(false, "Pick a provider.");
  const numeric = (k: AiSettingKey, min: number, max: number) => {
    const n = Number(str(fd, k));
    return Number.isFinite(n) && n >= min && n <= max ? String(n) : null;
  };
  const budget = numeric("daily_budget_inr", 0, 100000);
  const cap = numeric("daily_call_cap", 0, 100000);
  const maxTok = numeric("max_tokens", 50, 4000);
  const conf = numeric("auto_reply_min_confidence", 0.5, 1);
  const maxReplies = numeric("auto_reply_max_per_chat", 1, 10);
  if (!budget || !cap || !maxTok || !conf || !maxReplies) return res(false, "Check the numbers: budget, call limit, max tokens (50–4000), confidence (0.5–1) and replies per chat (1–10).");
  await saveAiSetting("provider", provider);
  for (const k of ["anthropic_model", "openai_model", "gemini_model"] as const) await saveAiSetting(k, str(fd, k).replace(/[^a-zA-Z0-9._:\-/]/g, "").slice(0, 80) || AI_DEFAULTS[k]);
  await saveAiSetting("daily_budget_inr", budget);
  await saveAiSetting("daily_call_cap", cap);
  await saveAiSetting("max_tokens", maxTok);
  await saveAiSetting("auto_reply_min_confidence", conf);
  await saveAiSetting("auto_reply_max_per_chat", maxReplies);
  await log("automation.ai.settings", null, `provider ${provider}, budget ₹${budget}/day`);
  return done("AI settings saved.");
}

export async function testAiAction(): Promise<ActionResult> {
  const s = await requirePermission("automation", "edit");
  const st = await aiStatus();
  if (!st.on) return res(false, st.reason ?? "AI is off.");
  const r = await aiComplete({ purpose: "connection_test", system: "Reply with exactly: OK", user: "ping", maxTokens: 16, staffId: s.uid });
  revalidatePath(PATH);
  return r.ok ? res(true, `Connected — ${st.provider} answered in ${r.latencyMs} ms (≈ ₹${(r.costInr ?? 0).toFixed(4)}).`) : res(false, r.reason ?? "No answer.");
}

export async function savePromptAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("automation", "edit");
  const key = str(fd, "prompt_key");
  const system = str(fd, "system_text");
  const user = str(fd, "user_template");
  const title = str(fd, "title").slice(0, 160);
  const maxTokens = Math.max(16, Math.min(4000, Number(str(fd, "max_tokens")) || 400));
  if (!/^[a-z][a-z0-9_]{2,59}$/.test(key)) return res(false, "Prompt key must look like chat_suggest_reply.");
  if (system.length < 10 || user.length < 3) return res(false, "Both the instructions and the message template need text.");
  const v = Number((await one<{ v: number | null }>("SELECT MAX(version) AS v FROM sky_ai_prompts WHERE prompt_key = ?", [key]))?.v ?? 0) + 1;
  await exec("UPDATE sky_ai_prompts SET is_active = 0 WHERE prompt_key = ?", [key]);
  await exec("INSERT INTO sky_ai_prompts (prompt_key, version, title, system_text, user_template, max_tokens, is_active, note, created_by) VALUES (?,?,?,?,?,?,1,?,?)", [key, v, title || key, system, user, maxTokens, str(fd, "note").slice(0, 300) || null, s.uid]);
  await log("automation.ai.prompt", key, `New version v${v}`);
  return done(`Saved as version ${v} and made active.`);
}

export async function activatePromptAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("automation", "edit");
  const key = str(fd, "prompt_key");
  const version = Number(str(fd, "version"));
  if (!(await one("SELECT id FROM sky_ai_prompts WHERE prompt_key = ? AND version = ?", [key, version]))) return res(false, "That version does not exist.");
  await exec("UPDATE sky_ai_prompts SET is_active = IF(version = ?, 1, 0) WHERE prompt_key = ?", [version, key]);
  await log("automation.ai.prompt.activate", key, `v${version}`);
  return done(`Version ${version} is now active.`);
}

/* ── Jobs & tasks ─────────────────────────────────────────────────────────────────────── */
export async function toggleJobAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("automation", "edit");
  const key = str(fd, "job_key");
  const on = str(fd, "enabled") === "1";
  const mins = Number(str(fd, "every_minutes"));
  const j = await one<{ label: string }>("SELECT label FROM sky_jobs WHERE job_key = ?", [key]);
  if (!j) return res(false, "That job does not exist.");
  if (fd.has("every_minutes")) {
    if (!Number.isFinite(mins) || mins < 1 || mins > 60 * 24 * 30) return res(false, "Run every 1 minute to 30 days.");
    await exec("UPDATE sky_jobs SET every_minutes = ?, enabled = ? WHERE job_key = ?", [Math.round(mins), on ? 1 : 0, key]);
  } else await exec("UPDATE sky_jobs SET enabled = ? WHERE job_key = ?", [on ? 1 : 0, key]);
  await log("automation.job.update", key, `${j.label}: ${on ? "on" : "off"}${fd.has("every_minutes") ? `, every ${mins} min` : ""}`);
  return done(`“${j.label}” saved.`);
}

export async function runJobNowAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("automation", "edit");
  const key = str(fd, "job_key");
  const out = await runDueJobs(key ? { only: key, force: true } : {});
  await log("automation.job.run", key || "due", key ? `Ran ${key} by hand` : "Ran all due jobs by hand");
  revalidatePath(PATH);
  if (!out.length) return res(true, "Nothing was due.");
  const bad = out.filter((o) => o.status === "error");
  return bad.length ? res(false, `${bad[0]!.key} failed: ${bad[0]!.result}`) : res(true, out.map((o) => `${o.key}: ${o.result}`).join(" · ").slice(0, 300));
}

export async function setTaskStatusAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("automation", "edit");
  const id = Number(str(fd, "id"));
  const status = str(fd, "status");
  if (!["open", "done", "dismissed"].includes(status)) return res(false, "Unknown status.");
  await exec("UPDATE sky_automation_tasks SET status = ?, done_at = IF(? = 'open', NULL, NOW()) WHERE id = ?", [status, status, id]);
  return done(status === "done" ? "Marked done." : status === "open" ? "Re-opened." : "Dismissed.");
}
