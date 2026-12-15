import "server-only";
import { exec, one, query } from "@/lib/db";
import { emitEvent } from "@/features/automation/emit";
import { notify, notifyStaff, notifyTemplate } from "@/features/notifications/notify";
import { openBusinessThread, isChatRole } from "@/features/messaging/service";
import { addExtraCredits, upsertPartner } from "./enquiryAdapter";
import { getPlan, getPro, type Pro } from "./queries";
import type { ProStatus } from "./types";

/** Everything that happens around a pick, a verification or a payment — kept out of the actions so admin and payment handlers share it. */

export async function afterPick(proId: number, caseId: number): Promise<{ threadId: number | null }> {
  const c = await one<{ id: number; code: string; enquiry_id: number | null; first_name: string; client_role: string | null; client_id: number | null; credits: number; category: string | null }>(
    "SELECT id, code, enquiry_id, first_name, client_role, client_id, credits, category FROM sky_pro_cases WHERE id = ? AND pro_id = ?", [caseId, proId]);
  const pro = await getPro(proId);
  if (!c || !pro) return { threadId: null };
  let threadId: number | null = null;
  // Contact opens only now, and only through the recorded chat (src/features/privacy). Guests (no account) are reached by Sky staff.
  if (c.client_role && c.client_id && isChatRole(c.client_role)) {
    const t = await openBusinessThread({ me: { role: "pro", id: proId }, target: { role: c.client_role, id: c.client_id }, contextType: "enquiry", contextRef: c.code, contextLabel: `Enquiry ${c.code} · ${pro.business_name || pro.name}` });
    if (t.ok) threadId = t.threadId;
  }
  if (threadId) {
    await exec("UPDATE sky_pro_cases SET thread_id = ? WHERE id = ?", [threadId, caseId]);
    if (c.enquiry_id) {
      await exec("UPDATE sky_enquiries SET thread_id = COALESCE(thread_id, ?) WHERE id = ?", [threadId, c.enquiry_id]);
      await exec("UPDATE sky_enquiry_picks SET thread_id = ? WHERE enquiry_id = ? AND partner_role = 'pro' AND partner_id = ?", [threadId, c.enquiry_id, proId]);
    }
  }
  await notifyTemplate("pro.lead_picked", { role: "pro", id: proId }, { first_name: c.first_name, credits: c.credits, link: `/pro/cases/${caseId}` });
  if (c.client_role && c.client_id) {
    await notifyTemplate("pro.client_matched", { role: c.client_role, id: c.client_id }, { pro: pro.business_name || pro.name, link: threadId ? `/${c.client_role === "entrepreneur" ? "engine" : "account"}/messages?t=${threadId}` : "/account" });
  }
  await emitEvent("enquiry.picked", { enquiryId: c.enquiry_id, caseId, proId, category: c.category, ownerRole: c.client_role, ownerId: c.client_id }, { role: "pro", id: proId });
  return { threadId };
}

/** Staff decision on a professional (verify / reject / suspend / back to pending). Caller audits. */
export async function setProStatus(proId: number, status: ProStatus, reason: string | null, staffId: number | null): Promise<boolean> {
  const before = await getPro(proId);
  if (!before) return false;
  await exec(
    `UPDATE sky_pros SET status = ?, status_reason = ?, verified_at = IF(? = 'verified', COALESCE(verified_at, NOW()), verified_at), verified_by = IF(? = 'verified', ?, verified_by) WHERE id = ?`,
    [status, reason?.slice(0, 250) || null, status, status, staffId, proId],
  );
  await upsertPartner(proId);
  const to = { role: "pro", id: proId };
  if (before.status !== status) {
    if (status === "verified") await notifyTemplate("pro.verified", to, { name: before.name.split(" ")[0] ?? "" }, { importance: "high" });
    if (status === "rejected") await notifyTemplate("pro.rejected", to, { reason: reason || "We couldn't verify your papers." });
    if (status === "suspended") await notifyTemplate("pro.suspended", to, { reason: reason || "Please contact Sky support." });
    await emitEvent(`pro.${status}`, { proId, type: before.type_key }, { role: "admin", id: staffId ?? 0 });
  }
  return true;
}

/** Recompute rating + count from published reviews. */
export async function refreshRating(proId: number): Promise<void> {
  const r = await one<{ a: number | null; n: number }>("SELECT AVG(rating) AS a, COUNT(*) AS n FROM sky_pro_reviews WHERE pro_id = ? AND status = 'published'", [proId]);
  await exec("UPDATE sky_pros SET rating = ?, rating_count = ? WHERE id = ?", [r?.a ? Math.round(r.a * 100) / 100 : 0, r?.n ?? 0, proId]);
  await upsertPartner(proId);
}

/* ── Plans and credits (called from the payment handlers once money is in) ───────────── */
export async function activateSubscription(subId: number, paymentId: number): Promise<void> {
  const s = await one<{ id: number; pro_id: number; plan_key: string; status: string; duration_days: number }>("SELECT id, pro_id, plan_key, status, duration_days FROM sky_pro_subscriptions WHERE id = ?", [subId]);
  if (!s || s.status === "active") return;
  const pro = await getPro(s.pro_id);
  if (!pro) return;
  // Renewing the same plan stacks on the days left; a new plan starts today.
  const left = pro.plan_key === s.plan_key && pro.plan_ends_at && new Date(pro.plan_ends_at.replace(" ", "T")).getTime() > Date.now() ? pro.plan_ends_at : null;
  await exec("UPDATE sky_pro_subscriptions SET status = 'expired' WHERE pro_id = ? AND status = 'active' AND id <> ?", [s.pro_id, s.id]);
  await exec(
    `UPDATE sky_pro_subscriptions SET status = 'active', payment_id = ?, starts_at = NOW(), ends_at = DATE_ADD(COALESCE(?, NOW()), INTERVAL ? DAY) WHERE id = ?`,
    [paymentId, left, s.duration_days, s.id]);
  const sub = await one<{ ends_at: string }>("SELECT ends_at FROM sky_pro_subscriptions WHERE id = ?", [s.id]);
  await exec("UPDATE sky_pros SET plan_key = ?, plan_ends_at = ? WHERE id = ?", [s.plan_key, sub?.ends_at ?? null, s.pro_id]);
  await upsertPartner(s.pro_id);
  const plan = await getPlan(s.plan_key);
  await notifyTemplate("pro.plan_active", { role: "pro", id: s.pro_id }, { plan: plan?.label ?? s.plan_key, detail: `${plan?.monthly_picks ?? 0} leads a month until ${String(sub?.ends_at ?? "").slice(0, 10)}.` });
}

export async function fulfilCreditOrder(orderId: number, paymentId: number): Promise<void> {
  const o = await one<{ id: number; pro_id: number; credits: number; status: string }>("SELECT id, pro_id, credits, status FROM sky_pro_credit_orders WHERE id = ?", [orderId]);
  if (!o || o.status === "paid") return;
  await exec("UPDATE sky_pro_credit_orders SET status = 'paid', payment_id = ?, paid_at = NOW() WHERE id = ?", [paymentId, o.id]);
  await addExtraCredits(o.pro_id, o.credits);
  await notifyTemplate("pro.plan_active", { role: "pro", id: o.pro_id }, { plan: "Extra leads", detail: `${o.credits} credits added. They carry over until you use them.` });
}

/** Paid plans that ran out go back to Free (run on dashboard load and by the automation scheduler). */
export async function expireSubscriptions(): Promise<number> {
  const due = await query<{ id: number }>("SELECT id FROM sky_pros WHERE plan_key <> 'free' AND plan_ends_at IS NOT NULL AND plan_ends_at < NOW() AND deleted_at IS NULL LIMIT 200");
  for (const p of due) {
    await exec("UPDATE sky_pros SET plan_key = 'free', plan_ends_at = NULL WHERE id = ?", [p.id]);
    await exec("UPDATE sky_pro_subscriptions SET status = 'expired' WHERE pro_id = ? AND status = 'active' AND ends_at < NOW()", [p.id]);
    await upsertPartner(p.id);
    await notify({ to: { role: "pro", id: p.id }, topic: "plans", title: "Your partner plan has ended", body: "You're back on the Free plan. Renew to get more leads and priority.", link: "/pro/plan", dedupe: `pro-plan-ended:${p.id}:${new Date().toISOString().slice(0, 7)}` });
  }
  return due.length;
}

export { notifyStaff };
export type { Pro };
