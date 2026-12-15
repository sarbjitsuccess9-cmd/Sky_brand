import "server-only";
import type { PoolConnection } from "mysql2/promise";
import { exec, one, query, transaction } from "@/lib/db";
import { flag } from "@/features/admin/flags";
import { getSetting } from "@/lib/settings";
import { legacyPlanEnum } from "@/features/home/plans";
import { emitEvent } from "@/features/automation/emit";
import { notifyTemplate } from "@/features/notifications/notify";
import { endDueGrants, convertGrants, planOnSale, type GrantRow } from "./grants";
import { expireStaleReservations } from "./core";

// Plan expiry for Business Engine accounts: ends -> grace days (everything still works, banner asks to renew) -> downgrade (job) -> renew restores.
// Reminders (3 days / 1 day / ended) are sent by the notification sweep; their link goes to /engine/billing/renew.
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

export async function expirySettings() {
  const grace = Math.max(0, Math.min(60, Number(await getSetting("plan_grace_days", "3"))));
  const to = (await getSetting("plan_downgrade_to", "starter")).trim() || "starter";
  const banner = Math.max(1, Math.min(60, Number(await getSetting("plan_banner_days", "7")) || 7));
  return { grace: Number.isFinite(grace) ? grace : 3, downgradeTo: to, bannerDays: banner };
}

export type PlanPhase = "ok" | "expiring" | "grace" | "lapsed";
export type PlanState = {
  entrepreneurId: number;
  planId: string;
  planName: string;
  endDate: string | null;
  daysLeft: number | null; // DATEDIFF(end, today): >= 0 = still running (0 = last day), < 0 = ended
  phase: PlanPhase;
  graceLeft: number; // days of grace left (only in the grace phase)
  graceDays: number;
  kind: "trial" | "free" | "grant" | "paid" | "admin" | "lapsed" | "other";
  /** The plan the renew button should offer (the one they had, never the downgrade plan). */
  renewPlanId: string;
  renewable: boolean; // false for negotiated "contact us" plans
  grantId: number | null;
  grantEnds: string | null;
  downgradedTo: string | null;
};

type EbRow = { id: number; sky_plan: string | null; subscription_plan: string; subscription_id: string | null; end: string | null; dd: number | null };

const kindOf = (subId: string | null): PlanState["kind"] => {
  const s = subId ?? "";
  if (s.startsWith("LAPSED-")) return "lapsed";
  if (s.startsWith("FREE-GRANT") || s.startsWith("GRANT")) return s.startsWith("GRANT") ? "grant" : "free";
  if (s.startsWith("TRIAL")) return "trial";
  if (s.startsWith("FREE-")) return "free";
  if (s.startsWith("PAID-") || s.startsWith("SUB-")) return "paid";
  if (s.startsWith("ADMIN-")) return "admin";
  return "other";
};

export async function getPlanState(entrepreneurId: number): Promise<PlanState | null> {
  const e = await one<EbRow>(
    `SELECT id, sky_plan, subscription_plan, subscription_id, DATE_FORMAT(subscription_end_date,'%Y-%m-%d') AS end, DATEDIFF(subscription_end_date, CURDATE()) AS dd FROM eb_vendor_list WHERE id = ?`,
    [entrepreneurId],
  );
  if (!e) return null;
  const { grace, downgradeTo } = await expirySettings();
  const planId = e.sky_plan ?? e.subscription_plan;
  const kind = kindOf(e.subscription_id);
  const lapse = kind === "lapsed" ? await one<{ plan_id: string; downgraded_to: string | null }>("SELECT plan_id, downgraded_to FROM sky_plan_lapses WHERE entrepreneur_id = ? AND restored_at IS NULL ORDER BY id DESC LIMIT 1", [e.id]) : null;
  const dd = e.dd == null ? null : Number(e.dd);
  let phase: PlanPhase = "ok";
  if (kind === "lapsed") phase = "lapsed";
  else if (dd !== null && dd < 0) phase = "grace";
  else if (dd !== null && dd <= (await expirySettings()).bannerDays) phase = "expiring";
  const renewPlanId = lapse?.plan_id ?? (planId === downgradeTo ? await lastPaidPlan(e.id) : planId);
  const plan = await planOnSale(renewPlanId);
  const grant = await one<{ id: number; ends_on: string }>("SELECT id, DATE_FORMAT(ends_on,'%Y-%m-%d') AS ends_on FROM sky_plan_grants WHERE entrepreneur_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1", [e.id]);
  return {
    entrepreneurId: e.id,
    planId,
    planName: cap(planId),
    endDate: e.end,
    daysLeft: dd,
    phase,
    graceLeft: phase === "grace" && dd !== null ? Math.max(0, grace + dd) : 0,
    graceDays: grace,
    kind,
    renewPlanId,
    renewable: !!plan && plan.contact_only === 0 && plan.plan_price > 0,
    grantId: grant?.id ?? null,
    grantEnds: grant?.ends_on ?? null,
    downgradedTo: lapse?.downgraded_to ?? null,
  };
}

async function lastPaidPlan(entrepreneurId: number): Promise<string> {
  const r = await one<{ plan_id: string }>("SELECT plan_id FROM sky_plan_subscriptions WHERE entrepreneur_id = ? ORDER BY id DESC LIMIT 1", [entrepreneurId]);
  return r?.plan_id ?? "ignite";
}

/** Moves the account to the downgrade plan and records the lapse (so a renewal can bring the old plan back). Idempotent per ended-on date. */
export async function lapseNow(entrepreneurId: number, reason: "expired" | "grant_ended" | "admin", conn?: PoolConnection, grantId: number | null = null, by: number | null = null): Promise<boolean> {
  const { grace, downgradeTo } = await expirySettings();
  const run = async (c: PoolConnection) => {
    const e = await one<{ sky_plan: string | null; subscription_plan: string; subscription_id: string | null; end: string | null }>(
      "SELECT sky_plan, subscription_plan, subscription_id, DATE_FORMAT(subscription_end_date,'%Y-%m-%d') AS end FROM eb_vendor_list WHERE id = ? FOR UPDATE",
      [entrepreneurId],
      c,
    );
    if (!e || (e.subscription_id ?? "").startsWith("LAPSED-")) return null;
    const plan = e.sky_plan ?? e.subscription_plan;
    if (plan === downgradeTo) return null;
    const endedOn = e.end ?? new Date().toISOString().slice(0, 10);
    await exec("INSERT INTO sky_plan_lapses (entrepreneur_id, plan_id, ended_on, grace_until, downgraded_to, reason, grant_id, created_by) VALUES (?,?,?, ? + INTERVAL ? DAY, ?,?,?,?)", [entrepreneurId, plan, endedOn, endedOn, grace, downgradeTo, reason, grantId, by], c);
    await exec("UPDATE eb_vendor_list SET sky_plan = ?, subscription_plan = ?, subscription_id = ? WHERE id = ?", [downgradeTo, legacyPlanEnum(downgradeTo), `LAPSED-EBUS${entrepreneurId}`, entrepreneurId], c);
    return plan;
  };
  const was = conn ? await run(conn) : await transaction(run);
  if (!was) return false;
  await notifyTemplate("plan.lapsed", { role: "entrepreneur", id: entrepreneurId }, { plan: cap(was), to: cap(downgradeTo) }, { kind: "plan", importance: "high", dedupe: `lapse:${entrepreneurId}:${new Date().toISOString().slice(0, 10)}`, once: true });
  await emitEvent("plan.lapsed", { plan: was, downgradedTo: downgradeTo, reason, userRole: "entrepreneur", userId: entrepreneurId }, { role: "entrepreneur", id: entrepreneurId });
  return true;
}

/** Admin override: bring an account back on its old plan (or a chosen one) for N days, without a payment. */
export async function restoreNow(entrepreneurId: number, days: number, planId?: string): Promise<{ ok: boolean; error?: string }> {
  const lapse = await one<{ plan_id: string }>("SELECT plan_id FROM sky_plan_lapses WHERE entrepreneur_id = ? AND restored_at IS NULL ORDER BY id DESC LIMIT 1", [entrepreneurId]);
  const target = planId || lapse?.plan_id;
  if (!target) return { ok: false, error: "No plan to restore — pick one." };
  const plan = await planOnSale(target);
  if (!plan) return { ok: false, error: "That plan isn't available." };
  if (!Number.isInteger(days) || days < 1 || days > 730) return { ok: false, error: "Choose 1 to 730 days." };
  await transaction(async (c) => {
    await exec("UPDATE eb_vendor_list SET sky_plan = ?, subscription_plan = ?, subscription_id = ?, subscription_start_date = CURDATE(), subscription_end_date = CURDATE() + INTERVAL ? DAY WHERE id = ?", [plan.plan_id, legacyPlanEnum(plan.plan_id), `ADMIN-EBUS${entrepreneurId}`, days, entrepreneurId], c);
    await exec("UPDATE sky_plan_lapses SET restored_at = NOW() WHERE entrepreneur_id = ? AND restored_at IS NULL", [entrepreneurId], c);
    await exec("INSERT INTO sky_plan_subscriptions (entrepreneur_id, plan_id, kind, starts_on, ends_on) VALUES (?, ?, 'admin', CURDATE(), CURDATE() + INTERVAL ? DAY)", [entrepreneurId, plan.plan_id, days], c);
  });
  await notifyTemplate("plan.restored", { role: "entrepreneur", id: entrepreneurId }, { plan: plan.plan_name, days }, { kind: "plan" });
  return { ok: true };
}

/** Admin override: push the end date by N days (also while in grace). */
export async function extendEnd(entrepreneurId: number, days: number): Promise<{ ok: boolean; error?: string; until?: string }> {
  if (!Number.isInteger(days) || days < 1 || days > 730) return { ok: false, error: "Choose 1 to 730 days." };
  const r = await exec("UPDATE eb_vendor_list SET subscription_end_date = GREATEST(COALESCE(subscription_end_date, CURDATE()), CURDATE()) + INTERVAL ? DAY WHERE id = ? AND COALESCE(subscription_id,'') NOT LIKE 'LAPSED-%'", [days, entrepreneurId]);
  if (!r.affectedRows) return { ok: false, error: "This account has already been downgraded — use Restore instead." };
  const e = await one<{ d: string }>("SELECT DATE_FORMAT(subscription_end_date,'%Y-%m-%d') AS d FROM eb_vendor_list WHERE id = ?", [entrepreneurId]);
  await notifyTemplate("plan.grant_extended", { role: "entrepreneur", id: entrepreneurId }, { plan: "Your", days, until: e?.d ?? "" }, { kind: "plan" });
  return { ok: true, until: e?.d };
}

/** Paid renewal / purchase fulfilled: clears the lapse, converts grants, adds coupon free days. */
export async function afterPlanPayment(entrepreneurId: number, paymentId: number, extraDays = 0) {
  if (extraDays > 0) {
    await exec("UPDATE eb_vendor_list SET subscription_end_date = subscription_end_date + INTERVAL ? DAY WHERE id = ?", [extraDays, entrepreneurId]);
    await exec("UPDATE sky_plan_subscriptions SET ends_on = ends_on + INTERVAL ? DAY WHERE payment_id = ?", [extraDays, paymentId]);
  }
  await exec("UPDATE sky_plan_lapses SET restored_at = NOW(), restored_payment_id = ? WHERE entrepreneur_id = ? AND restored_at IS NULL", [paymentId, entrepreneurId]);
  await convertGrants(entrepreneurId);
}

export type ExpiryRun = { grants: { ended: number; reverted: number; converted: number }; lapsed: number; holds: number; skipped: string };

/** The scheduler job (`plans.expiry`). `only` limits it to one account (admin "run for this account" / tests). */
export async function runPlanExpiry(opts: { only?: number } = {}): Promise<ExpiryRun> {
  const out: ExpiryRun = { grants: await endDueGrants(opts.only), lapsed: 0, holds: 0, skipped: "" };
  if (!opts.only) out.holds = await expireStaleReservations();
  if (!(await flag("plan_auto_downgrade", true))) {
    out.skipped = "auto-downgrade switch is off";
    return out;
  }
  const { grace, downgradeTo } = await expirySettings();
  const rows = await query<{ id: number }>(
    `SELECT e.id FROM eb_vendor_list e LEFT JOIN sky_plan_details d ON d.plan_id = COALESCE(e.sky_plan, e.subscription_plan)
     WHERE e.is_active = 1 AND e.subscription_end_date IS NOT NULL AND DATEDIFF(e.subscription_end_date, CURDATE()) < ?
       AND COALESCE(e.subscription_id, '') NOT LIKE 'LAPSED-%' AND COALESCE(e.sky_plan, e.subscription_plan) <> ? AND COALESCE(d.contact_only, 0) = 0
       ${opts.only ? "AND e.id = ?" : ""} LIMIT 1000`,
    opts.only ? [-grace, downgradeTo, opts.only] : [-grace, downgradeTo],
  );
  for (const r of rows) if (await lapseNow(r.id, "expired")) out.lapsed++;
  return out;
}

export const runSummary = (r: ExpiryRun) => `${r.grants.ended} grant(s) ended (${r.grants.reverted} reverted, ${r.grants.converted} converted), ${r.lapsed} account(s) downgraded, ${r.holds} stale coupon hold(s) cleared${r.skipped ? ` — ${r.skipped}` : ""}`;

export type { GrantRow };
