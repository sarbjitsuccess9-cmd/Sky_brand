import "server-only";
import type { PoolConnection } from "mysql2/promise";
import { exec, one, query, transaction } from "@/lib/db";
import { memo } from "@/lib/memo";
import { legacyPlanEnum } from "@/features/home/plans";
import { emitEvent } from "@/features/automation/emit";
import { notifyTemplate } from "@/features/notifications/notify";

// Plan grants ("Ignite for 60 days", "first 2 months free"): the same eb_vendor_list columns the admin plan editor writes
// (sky_plan + legacy ENUM through legacyPlanEnum()), plus a sky_plan_grants row that remembers what to go back to.
const RANK: Record<string, number> = { starter: 1, spark: 1, growth: 2, ignite: 2, accelerator: 3, ascend: 3, summit: 4, enterprise: 5, titan: 5, empire: 6 };
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

export type GrantRow = {
  id: number; entrepreneur_id: number; plan_id: string; kind: "grant" | "free_months" | "coupon_days" | "admin"; source: "link" | "coupon" | "admin"; link_id: number | null; coupon_id: number | null;
  starts_on: string; ends_on: string; prev_plan: string | null; prev_sub_id: string | null; prev_start: string | null; prev_end: string | null; after_action: "revert" | "ask_pay";
  status: "active" | "ended" | "revoked" | "converted"; extended_days: number; note: string | null; created_by: number | null; created_at: string; ended_at: string | null;
};

type Me = { id: number; sky_plan: string | null; subscription_plan: string; subscription_id: string | null; start: string | null; end: string | null; end_ok: number; paid_n: number; free_grant_n: number; name: string };

async function loadMe(id: number, conn?: PoolConnection, lock = false): Promise<Me | null> {
  return one<Me>(
    `SELECT e.id, e.name, e.sky_plan, e.subscription_plan, e.subscription_id, DATE_FORMAT(e.subscription_start_date,'%Y-%m-%d') AS start, DATE_FORMAT(e.subscription_end_date,'%Y-%m-%d') AS end,
            (e.subscription_end_date >= CURDATE()) AS end_ok,
            (SELECT COUNT(*) FROM sky_plan_subscriptions s WHERE s.entrepreneur_id = e.id AND s.kind = 'paid') AS paid_n,
            (SELECT COUNT(*) FROM sky_plan_grants g WHERE g.entrepreneur_id = e.id AND g.kind = 'free_months' AND g.status <> 'revoked') AS free_grant_n
     FROM eb_vendor_list e WHERE e.id = ? ${lock ? "FOR UPDATE" : ""}`,
    [id],
    conn,
  );
}

export async function planOnSale(planId: string): Promise<{ plan_id: string; plan_name: string; plan_price: number; contact_only: number } | null> {
  // Read on every Engine page for the expiry banner: shared in-process cache (15 s), dropped at once when a plan is edited in Admin → Plans.
  const key = String(planId).slice(0, 60);
  return memo(`plans:onsale:${key}`, 15_000, async () => {
    const p = await one<{ plan_id: string; plan_name: string; plan_price: number; contact_only: number | null }>(
      `SELECT s.plan_id, s.plan_name, s.plan_price, COALESCE(d.contact_only, 0) AS contact_only FROM subscription_plans s LEFT JOIN sky_plan_details d ON d.plan_id = s.plan_id
       WHERE s.plan_id = ? AND s.plan_type = 'eb_vendor' AND s.is_active = 1`,
      [planId],
    );
    return p ? { ...p, plan_price: Number(p.plan_price), contact_only: Number(p.contact_only) } : null;
  }, ["subscription_plans", "sky_plan_details"]);
}

export type GrantInput = {
  entrepreneurId: number;
  planId: string;
  /** Days of access (grants) — or use months for free_months. */
  days?: number;
  months?: number;
  kind: "grant" | "free_months" | "coupon_days" | "admin";
  source: "link" | "coupon" | "admin";
  linkId?: number | null;
  couponId?: number | null;
  afterAction?: "revert" | "ask_pay";
  createdBy?: number | null;
  note?: string;
};

export type GrantResult = { ok: true; grantId: number; until: string; planName: string } | { ok: false; error: string };

/** Gives an entrepreneur a plan for a fixed time. Returns the new end date. */
export async function grantPlan(i: GrantInput): Promise<GrantResult> {
  const plan = await planOnSale(i.planId);
  if (!plan) return { ok: false, error: "That plan isn't available." };
  const days = i.days ?? 0;
  const months = i.months ?? 0;
  if (days < 1 && months < 1) return { ok: false, error: "Choose how long the plan should run." };
  try {
    const r = await transaction(async (conn) => {
      const me = await loadMe(i.entrepreneurId, conn, true);
      if (!me) throw new Error("Account not found.");
      const cur = me.sky_plan ?? me.subscription_plan;
      const activeNow = Number(me.end_ok) === 1;
      const onPaid = /^(PAID|SUB)-/.test(me.subscription_id ?? "");
      if (i.kind === "free_months") {
        if (me.paid_n > 0) throw new Error("This offer is for new members — you've already paid for a plan.");
        if (me.free_grant_n > 0) throw new Error("You've already used a free-months offer.");
      }
      if (i.source !== "admin" && activeNow && onPaid && (RANK[cur] ?? 0) > (RANK[plan.plan_id] ?? 0)) throw new Error(`You're already on ${cap(cur)}, which is higher than ${plan.plan_name}.`);

      // The previous state to go back to: if a grant is already running, keep ITS "before" so nothing is lost.
      const running = await one<GrantRow>("SELECT * FROM sky_plan_grants WHERE entrepreneur_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1", [me.id], conn);
      const prev = running ? { plan: running.prev_plan, sub: running.prev_sub_id, start: running.prev_start, end: running.prev_end } : { plan: cur, sub: me.subscription_id, start: me.start, end: me.end };
      if (running) await exec("UPDATE sky_plan_grants SET status = 'ended', ended_at = NOW(), note = CONCAT(COALESCE(note,''), ' (replaced by a newer grant)') WHERE id = ?", [running.id], conn);

      const g = await exec(
        `INSERT INTO sky_plan_grants (entrepreneur_id, plan_id, kind, source, link_id, coupon_id, starts_on, ends_on, prev_plan, prev_sub_id, prev_start, prev_end, after_action, note, created_by)
         VALUES (?,?,?,?,?,?, CURDATE(), ${months ? "CURDATE() + INTERVAL ? MONTH" : "CURDATE() + INTERVAL ? DAY"}, ?,?,?,?, ?,?,?)`,
        [me.id, plan.plan_id, i.kind, i.source, i.linkId ?? null, i.couponId ?? null, months || days, prev.plan, prev.sub, prev.start, prev.end, i.afterAction ?? "ask_pay", (i.note ?? "").slice(0, 400) || null, i.createdBy ?? null],
        conn,
      );
      const subId = i.kind === "free_months" ? `FREE-GRANT${g.insertId}-EBUS${me.id}` : `GRANT${g.insertId}-EBUS${me.id}`;
      await exec(
        `UPDATE eb_vendor_list SET sky_plan = ?, subscription_plan = ?, subscription_id = ?, subscription_start_date = CURDATE(),
           subscription_end_date = (SELECT ends_on FROM sky_plan_grants WHERE id = ?) WHERE id = ?`,
        [plan.plan_id, legacyPlanEnum(plan.plan_id), subId, g.insertId, me.id],
        conn,
      );
      await exec("INSERT INTO sky_plan_subscriptions (entrepreneur_id, plan_id, kind, starts_on, ends_on) SELECT entrepreneur_id, plan_id, ?, starts_on, ends_on FROM sky_plan_grants WHERE id = ?", [i.kind === "free_months" ? "free" : "admin", g.insertId], conn);
      await exec("UPDATE sky_plan_lapses SET restored_at = NOW() WHERE entrepreneur_id = ? AND restored_at IS NULL", [me.id], conn);
      const until = (await one<{ d: string }>("SELECT DATE_FORMAT(ends_on,'%Y-%m-%d') AS d FROM sky_plan_grants WHERE id = ?", [g.insertId], conn))!.d;
      return { grantId: g.insertId, until, uid: me.id };
    });
    const label = months ? `${months} month${months === 1 ? "" : "s"}` : `${days} days`;
    await notifyTemplate("plan.granted", { role: "entrepreneur", id: r.uid }, { plan: plan.plan_name, duration: label, until: r.until }, { kind: "plan", dedupe: `grant:${r.grantId}`, once: true });
    await emitEvent("plan.granted", { grantId: r.grantId, plan: plan.plan_id, until: r.until, source: i.source, userRole: "entrepreneur", userId: r.uid }, { role: "entrepreneur", id: r.uid });
    return { ok: true, grantId: r.grantId, until: r.until, planName: plan.plan_name };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't apply the plan." };
  }
}

/** Put the account back where it was before the grant — or, if that has run out too, straight to the downgrade plan. */
async function revertFromGrant(g: GrantRow, conn: PoolConnection): Promise<"reverted" | "lapsed"> {
  const prevOk = g.prev_plan && g.prev_end && (await one<{ ok: number }>("SELECT (? >= CURDATE()) AS ok", [g.prev_end], conn))?.ok === 1;
  if (prevOk) {
    await exec(
      "UPDATE eb_vendor_list SET sky_plan = ?, subscription_plan = ?, subscription_id = ?, subscription_start_date = ?, subscription_end_date = ? WHERE id = ?",
      [g.prev_plan, legacyPlanEnum(String(g.prev_plan)), g.prev_sub_id, g.prev_start, g.prev_end, g.entrepreneur_id],
      conn,
    );
    return "reverted";
  }
  return "lapsed";
}

export async function getGrant(id: number): Promise<GrantRow | null> {
  return one<GrantRow>("SELECT * FROM sky_plan_grants WHERE id = ?", [id]);
}

/** Admin: add days to a running grant (and to the account's end date while the grant is still the active plan). */
export async function extendGrant(id: number, days: number, by: number | null): Promise<{ ok: boolean; error?: string; until?: string }> {
  if (!Number.isInteger(days) || days < 1 || days > 730) return { ok: false, error: "Extend by 1 to 730 days." };
  const g = await getGrant(id);
  if (!g) return { ok: false, error: "Grant not found." };
  if (g.status !== "active") return { ok: false, error: "Only a running grant can be extended. Make a new grant instead." };
  await transaction(async (conn) => {
    await exec("UPDATE sky_plan_grants SET ends_on = ends_on + INTERVAL ? DAY, extended_days = extended_days + ? WHERE id = ?", [days, days, id], conn);
    await exec("UPDATE eb_vendor_list SET subscription_end_date = (SELECT ends_on FROM sky_plan_grants WHERE id = ?) WHERE id = ? AND subscription_id LIKE ?", [id, g.entrepreneur_id, `%GRANT${id}-%`], conn);
    await exec("UPDATE sky_plan_subscriptions SET ends_on = (SELECT ends_on FROM sky_plan_grants WHERE id = ?) WHERE entrepreneur_id = ? AND plan_id = ? AND payment_id IS NULL ORDER BY id DESC LIMIT 1", [id, g.entrepreneur_id, g.plan_id], conn);
  });
  const until = (await getGrant(id))?.ends_on;
  await notifyTemplate("plan.grant_extended", { role: "entrepreneur", id: g.entrepreneur_id }, { plan: cap(g.plan_id), days, until: until ?? "" }, { kind: "plan" });
  void by;
  return { ok: true, until: until ? until.slice(0, 10) : undefined };
}

/** Admin: stop a grant now. The account goes back to what it had (if that is still valid) or to the downgrade plan. */
export async function revokeGrant(id: number): Promise<{ ok: boolean; error?: string; outcome?: string }> {
  const g = await getGrant(id);
  if (!g) return { ok: false, error: "Grant not found." };
  if (g.status !== "active") return { ok: false, error: "This grant has already ended." };
  const out = await transaction(async (conn) => {
    await exec("UPDATE sky_plan_grants SET status = 'revoked', ended_at = NOW() WHERE id = ?", [id], conn);
    const stillOnIt = await one("SELECT id FROM eb_vendor_list WHERE id = ? AND subscription_id LIKE ?", [g.entrepreneur_id, `%GRANT${id}-%`], conn);
    if (!stillOnIt) return "already_moved";
    const r = await revertFromGrant(g, conn);
    if (r === "lapsed") {
      const { lapseNow } = await import("./expiry");
      await lapseNow(g.entrepreneur_id, "grant_ended", conn, id);
    }
    return r;
  });
  return { ok: true, outcome: out };
}

/** Job: grants that ran out. Revert-type go back at once; ask-to-pay ones are left to the normal expiry flow (banner, reminders, grace, downgrade). */
export async function endDueGrants(only?: number): Promise<{ ended: number; reverted: number; converted: number }> {
  const due = await query<GrantRow>(`SELECT * FROM sky_plan_grants WHERE status = 'active' AND ends_on < CURDATE() ${only ? "AND entrepreneur_id = ?" : ""} ORDER BY id LIMIT 500`, only ? [only] : []);
  const out = { ended: 0, reverted: 0, converted: 0 };
  for (const g of due) {
    await transaction(async (conn) => {
      const me = await loadMe(g.entrepreneur_id, conn, true);
      const onGrant = me?.subscription_id?.includes(`GRANT${g.id}-`);
      if (me && !onGrant) {
        // They paid / were moved before the grant ended.
        await exec("UPDATE sky_plan_grants SET status = 'converted', ended_at = NOW() WHERE id = ?", [g.id], conn);
        out.converted++;
        return;
      }
      await exec("UPDATE sky_plan_grants SET status = 'ended', ended_at = NOW() WHERE id = ?", [g.id], conn);
      out.ended++;
      if (g.after_action === "revert") {
        const r = await revertFromGrant(g, conn);
        if (r === "reverted") {
          out.reverted++;
          return;
        }
        const { lapseNow } = await import("./expiry");
        await lapseNow(g.entrepreneur_id, "grant_ended", conn, g.id);
      }
    });
    if (g.after_action === "revert") await notifyTemplate("plan.grant_over", { role: "entrepreneur", id: g.entrepreneur_id }, { plan: cap(g.plan_id) }, { kind: "plan", dedupe: `grantover:${g.id}`, once: true });
  }
  return out;
}

export async function activeGrantFor(entrepreneurId: number): Promise<GrantRow | null> {
  return one<GrantRow>("SELECT * FROM sky_plan_grants WHERE entrepreneur_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1", [entrepreneurId]);
}

/** Paying while on a grant makes it "converted" (they are now a paying member). */
export async function convertGrants(entrepreneurId: number) {
  await exec("UPDATE sky_plan_grants SET status = 'converted', ended_at = NOW() WHERE entrepreneur_id = ? AND status IN ('active','ended') AND ends_on >= CURDATE() - INTERVAL 30 DAY", [entrepreneurId]);
}
