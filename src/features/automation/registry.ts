import "server-only";
import { safePath } from "@/lib/safeRedirect";
import { exec, one, query } from "@/lib/db";
import { flag } from "@/features/admin/flags";
import { notify, notifyTemplate, staffTargets } from "@/features/notifications/notify";
import { recipientsFor } from "@/features/notifications/recipients";
import { sendEmail } from "@/features/email/mailer";
import { autoReplyToChat, draftForRequest, suggestChatReply } from "./ai/chat";
import { aiClassify, aiStatus } from "./ai";
import { render, safeJson, getPath, type EventCtx } from "./conditions";
import { eventEnvelope, sendToEndpoint } from "./webhooks";
import { activeStaffSql } from "@/features/admin/staff/legacy";

/**
 * ACTION REGISTRY — each action type in catalog.ts (ACTION_SCHEMAS, shown in the builder) has its implementation here.
 * `mode`: live = real run · test = "send it for real, but only to me" (recipients are replaced by the tester, chats are never touched)
 *         · dry = describe what would happen, change nothing.
 * An action returns { status, message }; it must not throw (the engine also guards), and must be safe to run twice.
 */
export type RunMode = "live" | "test" | "dry";
export type ActionCtx = { event: EventCtx; eventId: number | null; ruleId: number | null; vars: Record<string, unknown>; mode: RunMode; testStaffId: number | null };
export type ActionOut = { status: "ok" | "skipped" | "error" | "wait"; message: string; waitMinutes?: number };
type Params = Record<string, unknown>;
type Handler = (ctx: ActionCtx, p: Params) => Promise<ActionOut>;

const s = (v: unknown) => (v == null ? "" : String(v));
const nz = (v: unknown) => Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0;
const ok = (message: string): ActionOut => ({ status: "ok", message });
const skip = (message: string): ActionOut => ({ status: "skipped", message });
const err = (message: string): ActionOut => ({ status: "error", message });
const idOf = (ctx: ActionCtx, key: string) => nz(getPath(ctx.event, `payload.${key}`));

type Target = { role: string; id: number };
const asTarget = (role: unknown, id: unknown): Target | null => (s(role) && nz(id) ? { role: s(role), id: nz(id) } : null);

export async function resolveTargets(ctx: ActionCtx, to: string, toValueRaw: string): Promise<{ targets: Target[]; label: string }> {
  const p = ctx.event.payload;
  const toValue = render(toValueRaw, ctx.event, ctx.vars);
  const fixedTester = ctx.mode === "test" && ctx.testStaffId ? [{ role: "admin", id: ctx.testStaffId }] : null;
  let targets: Target[] = [];
  let label = to;
  switch (to) {
    case "subject": {
      const t = asTarget(p.userRole, p.userId) ?? asTarget(p.role, p.id) ?? (ctx.event.actor && ctx.event.actor.role !== "admin" ? ctx.event.actor : null);
      if (t) targets = [t];
      label = "the person it is about";
      break;
    }
    case "owner": {
      const t = asTarget(p.ownerRole, p.ownerId);
      if (t) targets = [t];
      label = "the business owner";
      break;
    }
    case "actor":
      if (ctx.event.actor) targets = [ctx.event.actor];
      label = "the person who did it";
      break;
    case "assigned": {
      const id = nz(ctx.vars.assignedStaff);
      if (id) targets = [{ role: "admin", id }];
      label = "assigned staff";
      break;
    }
    case "staff_all":
      targets = await staffTargets();
      label = "all staff";
      break;
    case "staff_role": {
      const rows = await query<{ staff_id: number }>(
        `SELECT DISTINCT a.staff_id FROM staff_role_assignments a JOIN users u ON u.id = a.staff_id AND ${activeStaffSql("u")} WHERE a.is_active = 1 AND a.role_key = ?`, [toValue.trim()]).catch(() => []);
      targets = rows.map((r) => ({ role: "admin", id: r.staff_id }));
      if (!targets.length) {
        // nobody holds the role → fall back to the whole team so the message is never lost
        targets = await staffTargets();
        label = `staff role “${toValue}” (nobody holds it — sent to all staff)`;
      } else label = `staff role “${toValue}”`;
      break;
    }
    case "staff_id": {
      const id = nz(toValue);
      if (id) targets = [{ role: "admin", id }];
      label = `staff #${toValue}`;
      break;
    }
  }
  if (fixedTester && ctx.mode === "test") return { targets: fixedTester, label: `you (test) instead of ${label}` };
  return { targets: targets.slice(0, 200), label };
}

const notifyH: Handler = async (ctx, p) => {
  const title = render(s(p.title), ctx.event, ctx.vars).slice(0, 160);
  if (!title) return err("The notification has no title.");
  const body = render(s(p.body), ctx.event, ctx.vars).slice(0, 600);
  const linkRaw = render(s(p.link), ctx.event, ctx.vars);
  const link = safePath(linkRaw, "");
  const { targets, label } = await resolveTargets(ctx, s(p.to), s(p.to_value));
  if (!targets.length) return skip(`No one to notify (${label}).`);
  if (ctx.mode === "dry") return ok(`Would notify ${targets.length} (${label}): “${title}”`);
  const tpl = s(p.template).trim();
  if (tpl) {
    // Wording comes from a notification template (Admin → Notifications → Templates); event values fill the placeholders.
    const vars = Object.fromEntries(Object.entries(ctx.event.payload).filter(([, v]) => ["string", "number"].includes(typeof v)).map(([k, v]) => [k, v as string | number])) as Record<string, string | number>;
    await notifyTemplate(tpl, targets, { ...vars, link }, { kind: "automation", dedupe: ctx.eventId ? `auto:${ctx.ruleId}:${ctx.eventId}` : undefined });
    return ok(`Sent template “${tpl}” to ${targets.length} (${label})`);
  }
  await notify({ to: targets, topic: (s(p.topic) || "general") as never, title, body, link, kind: "automation", dedupe: ctx.eventId ? `auto:${ctx.ruleId}:${ctx.eventId}` : undefined });
  return ok(`Notified ${targets.length} (${label}): “${title}”`);
};

const createTaskH: Handler = async (ctx, p) => {
  const title = render(s(p.title), ctx.event, ctx.vars).slice(0, 200);
  if (!title) return err("The task has no title.");
  const priority = ["low", "normal", "high"].includes(s(p.priority)) ? s(p.priority) : "normal";
  const due = nz(p.due_hours);
  if (ctx.mode !== "live") return ok(`${ctx.mode === "test" ? "(test) " : ""}Would create task “${title}” (${priority}${due ? `, due in ${due} h` : ""})${ctx.mode === "test" ? " — not created in a test" : ""}`);
  const assigned = nz(ctx.vars.assignedStaff) || null;
  const r = await exec(
    `INSERT INTO sky_automation_tasks (title, body, link, priority, assigned_staff, due_at, rule_id, event_id) VALUES (?,?,?,?,?, ${due ? "NOW() + INTERVAL ? HOUR" : "NULL"}, ?, ?)`,
    [title, render(s(p.body), ctx.event, ctx.vars).slice(0, 1000) || null, render(s(p.link), ctx.event, ctx.vars).slice(0, 300) || null, priority, assigned, ...(due ? [due] : []), ctx.ruleId, ctx.eventId],
  );
  ctx.vars.taskId = r.insertId;
  return ok(`Created task #${r.insertId} “${title}”`);
};

async function staffPool(roleKey: string): Promise<number[]> {
  const sql = roleKey
    ? `SELECT DISTINCT a.staff_id AS id FROM staff_role_assignments a JOIN users u ON u.id = a.staff_id AND ${activeStaffSql("u")}
       LEFT JOIN sky_staff_profiles sp ON sp.user_id = u.id WHERE a.is_active = 1 AND a.role_key = ? AND COALESCE(sp.status,'active') = 'active' ORDER BY a.staff_id`
    : `SELECT u.id FROM users u LEFT JOIN sky_staff_profiles sp ON sp.user_id = u.id WHERE ${activeStaffSql("u")} AND COALESCE(sp.status,'active') = 'active' ORDER BY u.id`;
  return (await query<{ id: number }>(sql, roleKey ? [roleKey] : []).catch(() => [])).map((r) => r.id);
}

const assignH: Handler = async (ctx, p) => {
  const strategy = s(p.strategy) || "round_robin";
  const roleKey = s(p.role_key).replace(/[^a-z0-9_]/gi, "");
  const target = s(p.target) || "task";
  let pool = strategy === "specific" ? (nz(p.staff_id) ? [nz(p.staff_id)] : []) : await staffPool(roleKey);
  if (!pool.length && strategy !== "specific" && roleKey) pool = await staffPool(""); // nobody holds the role → anyone active
  if (!pool.length) return skip("No staff available to assign.");
  let pick = pool[0]!;
  if (strategy === "round_robin") {
    const key = `${ctx.ruleId ?? 0}:${roleKey || "all"}`.slice(0, 80);
    const last = nz((await one<{ last_staff_id: number }>("SELECT last_staff_id FROM sky_automation_rr WHERE rr_key = ?", [key]))?.last_staff_id);
    pick = pool.find((id) => id > last) ?? pool[0]!;
    if (ctx.mode !== "dry") await exec("INSERT INTO sky_automation_rr (rr_key, last_staff_id) VALUES (?,?) ON DUPLICATE KEY UPDATE last_staff_id = VALUES(last_staff_id)", [key, pick]);
  } else if (strategy === "least_busy") {
    const rows = await query<{ id: number; n: number }>(
      `SELECT u.id, (SELECT COUNT(*) FROM sky_automation_tasks t WHERE t.assigned_staff = u.id AND t.status = 'open')
              + (SELECT COUNT(*) FROM sky_requests r WHERE r.assigned_staff = u.id AND r.status IN ('assigned','in_progress')) AS n
       FROM users u WHERE u.id IN (?) ORDER BY n, u.id`, [pool]);
    pick = rows[0]?.id ?? pool[0]!;
  }
  const who = (await one<{ n: string }>("SELECT TRIM(CONCAT(firstname,' ',COALESCE(lastname,''))) AS n FROM users WHERE id = ?", [pick]))?.n || `staff #${pick}`;
  ctx.vars.assignedStaff = pick;
  ctx.vars.assignedName = who;
  if (ctx.mode === "dry") return ok(`Would assign to ${who} (${strategy.replace("_", "-")}${roleKey ? `, role ${roleKey}` : ""})`);
  if (target === "task" && nz(ctx.vars.taskId)) {
    await exec("UPDATE sky_automation_tasks SET assigned_staff = ? WHERE id = ?", [pick, nz(ctx.vars.taskId)]);
    return ok(`Assigned task #${ctx.vars.taskId} to ${who}`);
  }
  if (target === "request") {
    const rid = idOf(ctx, "requestId");
    if (!rid) return skip(`Picked ${who}, but the event has no requestId.`);
    if (ctx.mode === "test") return ok(`(test) Would give request #${rid} to ${who}`);
    const r = await exec("UPDATE sky_requests SET assigned_staff = ?, status = IF(status = 'requested','assigned',status), assigned_at = NOW(), queue_since = NULL WHERE id = ? AND status IN ('requested','assigned','in_progress')", [pick, rid]);
    return r.affectedRows ? ok(`Assigned request #${rid} to ${who}`) : skip(`Request #${rid} is already closed.`);
  }
  return ok(`Picked ${who} for later steps`);
};

const emailH: Handler = async (ctx, p) => {
  const subject = render(s(p.subject), ctx.event, ctx.vars).slice(0, 180);
  const body = render(s(p.body), ctx.event, ctx.vars).slice(0, 4000);
  if (!subject || !body) return err("The e-mail needs a subject and a message.");
  let emails: string[] = [];
  let label = "";
  if (s(p.to) === "address" && ctx.mode !== "test") {
    emails = [render(s(p.to_value), ctx.event, ctx.vars).trim()].filter(Boolean);
    label = "a fixed address";
  } else {
    const { targets, label: l } = await resolveTargets(ctx, s(p.to) === "address" ? "staff_id" : s(p.to), s(p.to_value));
    label = l;
    const rec = await recipientsFor(targets);
    emails = [...rec.values()].map((r) => r.email).filter((e): e is string => Boolean(e));
  }
  emails = [...new Set(emails)].slice(0, 25);
  if (!emails.length) return skip(`No e-mail address found (${label}).`);
  if (ctx.mode === "dry") return ok(`Would e-mail ${emails.length} (${label}): “${subject}”`);
  let sent = 0;
  for (const to of emails) if ((await sendEmail({ to, subject, templateParams: { message: body } })).sent) sent++;
  return sent ? ok(`E-mailed ${sent}/${emails.length} (${label})`) : skip(`E-mail is not configured (or was refused) — ${emails.length} message(s) not delivered.`);
};

const webhookH: Handler = async (ctx, p) => {
  if (!(await flag("webhooks_out", true))) return skip("Outbound webhooks are switched off (Feature switches → Outbound webhooks).");
  const ep = await one<{ id: number; name: string; enabled: number }>("SELECT id, name, enabled FROM sky_webhook_endpoints WHERE id = ?", [nz(p.endpoint_id)]);
  if (!ep) return err("The webhook endpoint no longer exists.");
  if (!ep.enabled) return skip(`Endpoint “${ep.name}” is switched off.`);
  let env: Record<string, unknown> = eventEnvelope(ctx.event.type, ctx.event.payload, ctx.event.actor, ctx.eventId);
  if (s(p.mode) === "custom") {
    const custom = safeJson<Record<string, unknown> | null>(render(s(p.custom), ctx.event, ctx.vars), null);
    if (!custom) return err("The custom JSON is not valid after filling in the {{values}}.");
    env = { ...env, data: custom };
  }
  if (ctx.mode === "dry") return ok(`Would POST ${ctx.event.type} to “${ep.name}”`);
  const r = await sendToEndpoint(ep.id, ctx.event.type, env, { eventId: ctx.eventId, test: ctx.mode === "test" });
  return r.result?.ok ? ok(`Delivered to “${ep.name}” (${r.result.status}, ${r.result.ms} ms)`) : { status: "error", message: `“${ep.name}” did not accept it yet (${r.result?.error ?? "queued"}) — it will retry automatically.` };
};

const addTagH: Handler = async (ctx, p) => {
  const tag = render(s(p.tag), ctx.event, ctx.vars).trim().toLowerCase().replace(/[^a-z0-9:_\- ]/g, "").slice(0, 60);
  if (!tag) return err("The tag is empty.");
  const e = s(p.entity);
  const pl = ctx.event.payload;
  const t: Target | null =
    e === "chat" ? { role: "chat", id: nz(pl.threadId) } : e === "request" ? { role: "request", id: nz(pl.requestId) } : e === "order" ? { role: "order", id: nz(pl.orderId) }
    : e === "enquiry" ? { role: "enquiry", id: nz(pl.enquiryId) } : asTarget(pl.userRole, pl.userId) ?? asTarget(pl.role, pl.id);
  if (!t || !t.id) return skip("The event has nothing of that kind to tag.");
  if (ctx.mode === "dry") return ok(`Would tag ${t.role} #${t.id} “${tag}”`);
  await exec("INSERT IGNORE INTO sky_automation_tags (entity_type, entity_id, tag, rule_id) VALUES (?,?,?,?)", [t.role, t.id, tag, ctx.ruleId]);
  return ok(`Tagged ${t.role} #${t.id} “${tag}”`);
};

const FIELDS: Record<string, { sql: string; idKey: string; allowed?: string[]; pattern?: RegExp; testSafe: boolean }> = {
  "request.status": { sql: "UPDATE sky_requests SET status = ?, closed_at = IF(? IN ('done','cancelled'), NOW(), closed_at) WHERE id = ? AND status NOT IN ('done','cancelled')", idKey: "requestId", allowed: ["assigned", "in_progress", "done", "cancelled"], testSafe: false },
  "chat.team": { sql: "UPDATE sky_chat_threads SET team = ? WHERE id = ? AND status <> 'closed'", idKey: "threadId", pattern: /^[a-z0-9_-]{2,40}$/i, testSafe: false },
  "chat.topic": { sql: "UPDATE sky_chat_threads SET topic = ? WHERE id = ? AND status <> 'closed'", idKey: "threadId", pattern: /^[a-z0-9:_\-/.]{2,80}$/i, testSafe: false },
  "task.priority": { sql: "UPDATE sky_automation_tasks SET priority = ? WHERE id = ?", idKey: "", allowed: ["low", "normal", "high"], testSafe: true },
  "enquiry.status": { sql: "UPDATE sky_store_enquiries SET status = ? WHERE id = ?", idKey: "enquiryId", allowed: ["new", "contacted", "closed"], testSafe: false },
  "lead.status": { sql: "UPDATE partner_leads SET status = ? WHERE id = ?", idKey: "leadId", allowed: ["new", "contacted", "closed"], testSafe: false },
};
const setFieldH: Handler = async (ctx, p) => {
  const f = FIELDS[s(p.target)];
  if (!f) return err("That field cannot be set by automation.");
  const value = render(s(p.value), ctx.event, ctx.vars).trim();
  if ((f.allowed && !f.allowed.includes(value)) || (f.pattern && !f.pattern.test(value))) return err(`“${value}” is not an allowed value for ${s(p.target)}.`);
  const id = f.idKey ? idOf(ctx, f.idKey) : nz(ctx.vars.taskId);
  if (!id) return skip(`The event has no ${f.idKey || "task"} to change.`);
  if (ctx.mode === "dry") return ok(`Would set ${s(p.target)} of #${id} to “${value}”`);
  if (ctx.mode === "test" && !f.testSafe) return ok(`(test) Would set ${s(p.target)} of #${id} to “${value}” — not changed in a test`);
  const params = s(p.target) === "request.status" ? [value, value, id] : [value, id];
  const r = await exec(f.sql, params);
  return r.affectedRows ? ok(`Set ${s(p.target)} of #${id} to “${value}”`) : skip(`Nothing changed (#${id} is closed or already ${value}).`);
};

const aiReplyH: Handler = async (ctx, p) => {
  const mode = s(p.mode) === "auto" ? "auto" : "draft";
  const threadId = idOf(ctx, "threadId");
  const requestId = idOf(ctx, "requestId");
  const st = await aiStatus();
  if (mode === "auto" && !st.autoReplyFlag) return skip("AI auto-reply switch is off — nothing sent.");
  if (!st.on) return skip(`AI is off — ${st.reason}`);
  if (!threadId && !requestId) return skip("The event has no chat or request to answer.");
  if (ctx.mode === "dry") return ok(`Would ${mode === "auto" ? "auto-reply or hand over" : "write a draft"} for ${threadId ? `chat #${threadId}` : `request #${requestId}`}`);
  if (threadId && mode === "auto") {
    const r = await autoReplyToChat(threadId, { minConfidence: Number(p.min_confidence) > 0 ? Number(p.min_confidence) : undefined, dryRun: ctx.mode === "test" });
    return r.action === "off" ? skip(r.detail) : r.action === "skipped" ? skip(r.detail) : ok(`${r.action === "answered" ? "Answered" : "Handed over"}: ${r.detail}`);
  }
  const r = threadId ? await suggestChatReply(threadId, null) : await draftForRequest(requestId, null);
  return r.ok ? ok(`Draft saved (#${r.draftId}) for staff to review`) : skip(r.reason ?? "No draft this time.");
};

const aiClassifyH: Handler = async (ctx, p) => {
  const labels = s(p.labels).split(",").map((x) => x.trim()).filter(Boolean).slice(0, 12);
  if (labels.length < 2) return err("Give at least two labels.");
  const text = s(getPath(ctx.event, s(p.text_field) || "payload.preview")) || s(ctx.event.payload.text);
  if (!text) return skip("The event has no text to read.");
  const st = await aiStatus();
  if (!st.on) return skip(`AI is off — ${st.reason}`);
  if (ctx.mode === "dry") return ok(`Would classify the text into: ${labels.join(", ")}`);
  const r = await aiClassify(text, labels, { refType: "event", refId: ctx.eventId ?? undefined });
  if (!r.ok || !r.label) return skip(r.reason ?? "No label this time.");
  ctx.vars.aiLabel = r.label;
  const pl = ctx.event.payload;
  const t = nz(pl.threadId) ? { role: "chat", id: nz(pl.threadId) } : nz(pl.requestId) ? { role: "request", id: nz(pl.requestId) } : null;
  if (t) await exec("INSERT IGNORE INTO sky_automation_tags (entity_type, entity_id, tag, rule_id) VALUES (?,?,?,?)", [t.role, t.id, `ai:${r.label}`, ctx.ruleId]);
  return ok(`Labelled “${r.label}” (${Math.round((r.confidence ?? 0) * 100)}%)`);
};

const delayH: Handler = async (ctx, p) => {
  const minutes = Math.min(nz(p.minutes), 60 * 24 * 14);
  if (!minutes) return err("Say how many minutes to wait.");
  return { status: "wait", message: `Waiting ${minutes} min, then continuing`, waitMinutes: minutes };
};

export const HANDLERS: Record<string, Handler> = {
  notify: notifyH, create_task: createTaskH, assign_to_staff: assignH, send_email: emailH, webhook: webhookH,
  add_tag: addTagH, set_field: setFieldH, ai_reply: aiReplyH, ai_classify: aiClassifyH, delay: delayH,
};
