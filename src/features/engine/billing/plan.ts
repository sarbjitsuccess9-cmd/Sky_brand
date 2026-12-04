import "server-only";
import { exec, one, transaction } from "@/lib/db";
import { legacyPlanEnum } from "@/features/home/plans";

// Plan activation for Business Engine accounts (eb_vendor_list). History in sky_plan_subscriptions.
// Free months (Ignite 2, Ascend 1) can be claimed once per plan; the sign-up trial counts as the trial plan's free months.
export const PLAN_GST = 18;

// Billing cycles: pay for N months up front, get some free. Change the numbers here (one place) to change every price shown.
export type CycleKey = "monthly" | "halfyearly" | "yearly";
export const CYCLES: Record<CycleKey, { label: string; months: number; freeMonths: number; blurb: string }> = {
  monthly: { label: "Monthly", months: 1, freeMonths: 0, blurb: "Pay month by month" },
  halfyearly: { label: "6 months", months: 6, freeMonths: 1, blurb: "1 month free" },
  yearly: { label: "Yearly", months: 12, freeMonths: 2, blurb: "2 months free" },
};
export const isCycle = (v: unknown): v is CycleKey => v === "monthly" || v === "halfyearly" || v === "yearly";

/** What the member pays for a plan on a cycle (before GST), the months they get, and the effective monthly price. */
export function cyclePrice(monthlyPrice: number, cycle: CycleKey) {
  const c = CYCLES[cycle];
  const amount = Math.round(monthlyPrice * (c.months - c.freeMonths) * 100) / 100;
  const total = Math.round(amount * (1 + PLAN_GST / 100) * 100) / 100;
  return { months: c.months, amount, total, gst: Math.round((total - amount) * 100) / 100, perMonth: Math.round((amount / c.months) * 100) / 100, saves: Math.round(monthlyPrice * c.freeMonths * 100) / 100 };
}

export type SalePlan = { plan_id: string; plan_name: string; plan_price: number; plan_duration_months: number; free_months: number; contact_only: number };

export async function getSalePlan(planId: string): Promise<SalePlan | null> {
  const p = await one<SalePlan>(
    `SELECT s.plan_id, s.plan_name, s.plan_price, s.plan_duration_months, COALESCE(d.free_months, 0) AS free_months, COALESCE(d.contact_only, 0) AS contact_only
     FROM subscription_plans s JOIN sky_plan_details d ON d.plan_id = s.plan_id
     WHERE s.plan_id = ? AND s.plan_type = 'eb_vendor' AND s.is_active = 1`,
    [String(planId).slice(0, 50)],
  );
  return p ? { ...p, plan_price: Number(p.plan_price), plan_duration_months: Number(p.plan_duration_months) || 1, free_months: Number(p.free_months) } : null;
}

type Me = { id: number; sky_plan?: string | null; subscription_plan: string; subscription_id: string | null };
export const inFreePeriod = (me: Pick<Me, "subscription_id">) => /^(TRIAL|FREE-)/.test(me.subscription_id ?? "");

export async function freeMonthsAvailable(me: Me, plan: SalePlan): Promise<number> {
  if (!plan.free_months) return 0;
  const current = me.sky_plan ?? me.subscription_plan;
  if (current === plan.plan_id && inFreePeriod(me)) return 0; // already using them
  const used = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_plan_subscriptions WHERE entrepreneur_id = ? AND plan_id = ? AND kind = 'free'", [me.id, plan.plan_id]);
  if (Number(used?.n) > 0) return 0;
  if (String(me.subscription_id ?? "").startsWith("TRIAL") && current === plan.plan_id) return 0;
  return plan.free_months;
}

export async function activateFree(me: Me, plan: SalePlan): Promise<{ ok: boolean; error?: string; until?: string }> {
  const months = await freeMonthsAvailable(me, plan);
  if (!months) return { ok: false, error: `The free months on ${plan.plan_name} have already been used on this account.` };
  return transaction(async (conn) => {
    await exec(
      `UPDATE eb_vendor_list SET sky_plan = ?, subscription_plan = ?, subscription_id = ?,
         subscription_start_date = CURDATE(), subscription_end_date = CURDATE() + INTERVAL ? MONTH WHERE id = ?`,
      [plan.plan_id, legacyPlanEnum(plan.plan_id), `FREE-${plan.plan_id.toUpperCase()}-EBUS${me.id}`, months, me.id],
      conn,
    );
    await exec(
      "INSERT INTO sky_plan_subscriptions (entrepreneur_id, plan_id, kind, starts_on, ends_on) VALUES (?, ?, 'free', CURDATE(), CURDATE() + INTERVAL ? MONTH)",
      [me.id, plan.plan_id, months],
      conn,
    );
    const row = await one<{ until: string }>("SELECT DATE_FORMAT(subscription_end_date, '%Y-%m-%d') AS until FROM eb_vendor_list WHERE id = ?", [me.id], conn);
    return { ok: true, until: row?.until };
  });
}

/** Paid month(s): renewing the same plan extends from the current end date (so paying during free months starts after them). */
export async function activatePaid(entrepreneurId: number, planId: string, paymentId: number, monthsOverride?: number): Promise<void> {
  const plan = await getSalePlan(planId);
  if (!plan) throw new Error(`Plan ${planId} is not on sale`);
  const months = monthsOverride ?? plan.plan_duration_months;
  await transaction(async (conn) => {
    const me = await one<{ sky_plan: string | null; subscription_plan: string; end_ok: number; end_date: string | null }>(
      "SELECT sky_plan, subscription_plan, (subscription_end_date >= CURDATE()) AS end_ok, subscription_end_date AS end_date FROM eb_vendor_list WHERE id = ? FOR UPDATE",
      [entrepreneurId],
      conn,
    );
    if (!me) throw new Error("Account not found");
    const same = (me.sky_plan ?? me.subscription_plan) === plan.plan_id && Number(me.end_ok) === 1;
    const from = same ? "subscription_end_date" : "CURDATE()";
    await exec(
      `UPDATE eb_vendor_list SET sky_plan = ?, subscription_plan = ?, subscription_id = ?,
         subscription_start_date = IF(?, COALESCE(subscription_start_date, CURDATE()), CURDATE()),
         subscription_end_date = ${from} + INTERVAL ? MONTH WHERE id = ?`,
      [plan.plan_id, legacyPlanEnum(plan.plan_id), `PAID-EBUS${entrepreneurId}`, same ? 1 : 0, months, entrepreneurId],
      conn,
    );
    await exec(
      `INSERT INTO sky_plan_subscriptions (entrepreneur_id, plan_id, kind, starts_on, ends_on, payment_id)
       VALUES (?, ?, 'paid', ${same ? "?" : "CURDATE()"}, (SELECT subscription_end_date FROM eb_vendor_list WHERE id = ?), ?)`,
      same ? [entrepreneurId, plan.plan_id, me.end_date, entrepreneurId, paymentId] : [entrepreneurId, plan.plan_id, entrepreneurId, paymentId],
      conn,
    );
    await exec("INSERT INTO eb_messages (user_id, sender, body) VALUES (?, 'team', ?)", [entrepreneurId, `Payment received — ${plan.plan_name} is active for ${months === 1 ? "1 month" : `${months} months`}. Thank you for growing with Sky Brand!`], conn);
  });
}
