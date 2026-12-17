"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { flag } from "@/features/admin/flags";
import { audit } from "@/features/admin/audit";
import type { ActionResult } from "@/features/admin/types";
import { allowShared, clientIp } from "@/lib/rateLimit";
import { getSession } from "@/lib/session";
import { field } from "@/lib/utils";
import { autoOffer, closeEnquiry, createEnquiry, grantCredits, logEvent, offerTo, pick, release, setting, upsertPartner } from "./core";

/* ── Public: "tell us what you need" ──────────────────────────────────────────────────────── */
export type EnquiryState = { ok?: boolean; error?: string; code?: string } | undefined;

export async function submitEnquiryAction(_p: EnquiryState, fd: FormData): Promise<EnquiryState> {
  if (!(await flag("enquiry_engine", true))) return { error: "Enquiries are paused for a moment. Please try again soon." };
  if (field(fd, "website")) return { ok: true, code: "ENQ-SENT" }; // honeypot
  const ip = await clientIp();
  const limit = await setting("max_per_ip_hour", 5);
  if (!await allowShared(`enquiry:${ip}`, limit, 60 * 60_000)) return { error: "You've sent a few requests already — please wait a little before sending another." };
  const s = await getSession();
  const owner = s && s.role !== "admin" ? { role: s.role, id: s.uid } : null;
  const ref = field(fd, "ref").replace(/[^a-z0-9:_-]/gi, "").slice(0, 60) || null;
  const src = ref?.split(":")[0] ?? "";
  const source = ({ product: "product_enquiry", store: "store_enquiry", pro: "pro_enquiry", venture: "venture_enquiry" } as Record<string, string>)[src] ?? "enquiry";
  const r = await createEnquiry({
    source, sourceRef: ref, category: field(fd, "category"), need: field(fd, "need"), name: field(fd, "name") || s?.name || "", phone: field(fd, "phone"), email: field(fd, "email") || s?.email || "",
    owner, city: field(fd, "city"), state: field(fd, "state"), budgetBand: field(fd, "budget"), urgency: field(fd, "urgency"),
  });
  if (!r.ok) return { error: r.error };
  return { ok: true, code: r.code };
}

/* ── Admin ────────────────────────────────────────────────────────────────────────────────── */
const MODULE = "leads";
const res = (ok: boolean, message: string): ActionResult => ({ ok, message, ts: Date.now() });
const done = (m: string) => {
  revalidatePath("/admin/enquiries", "layout");
  return res(true, m);
};
const num = (fd: FormData, k: string) => Number(field(fd, k)) || 0;
const log = (action: string, id: number | string | null, detail: string) => audit({ action, module: MODULE, targetType: "enquiry", targetId: id, detail });
const partnerOf = (fd: FormData) => {
  const [role, id] = field(fd, "partner").split(":");
  return role && Number(id) ? { role, id: Number(id) } : null;
};

export async function offerEnquiryAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  if (field(fd, "partner") === "auto") {
    const n = await autoOffer(id, num(fd, "count") || undefined);
    await log("enquiry.offer", id, `auto: ${n} offer(s)`);
    return n ? done(`Offered to ${n} more partner(s)`) : res(false, "No eligible partner is free right now (check categories, cities and credits).");
  }
  const p = partnerOf(fd);
  if (!p) return res(false, "Pick a partner.");
  const r = await offerTo(id, p, s.uid);
  if (!r.ok) return res(false, r.error);
  await log("enquiry.offer", id, `${p.role}:${p.id}`);
  return done("Offered");
}

export async function assignEnquiryAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const p = partnerOf(fd);
  if (!p) return res(false, "Pick the partner who should take it.");
  const r = await pick(id, p, { force: true, by: s.uid });
  if (!r.ok) return res(false, r.error);
  await log("enquiry.assign", id, `staff assigned to ${p.role}:${p.id}`);
  return done("Assigned — no credit was charged");
}

export async function releaseEnquiryAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const p = partnerOf(fd);
  if (!p) return res(false, "Pick the partner.");
  const r = await release(id, p, field(fd, "reason") || "Taken back by staff", { by: s.uid });
  if (!r.ok) return res(false, r.error);
  await log("enquiry.release", id, `${p.role}:${p.id} (credit refunded)`);
  return done("Taken back — the credit was returned and others were offered it");
}

export async function withdrawOfferAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const p = partnerOf(fd);
  if (!p) return res(false, "Pick the partner.");
  await exec("UPDATE sky_enquiry_offers SET state = 'withdrawn', decided_at = NOW() WHERE enquiry_id = ? AND partner_role = ? AND partner_id = ? AND state IN ('offered','viewed')", [num(fd, "id"), p.role, p.id]);
  await logEvent(num(fd, "id"), "withdrawn", p, "by staff");
  await log("enquiry.withdraw", num(fd, "id"), `${p.role}:${p.id}`);
  return done("Offer withdrawn");
}

export async function closeEnquiryAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const status = field(fd, "status") === "cancelled" ? "cancelled" : "closed";
  const reason = field(fd, "reason") || (status === "cancelled" ? "Cancelled by staff" : "Closed by staff");
  const r = await closeEnquiry(num(fd, "id"), status, reason, s.uid);
  if (!r.ok) return res(false, r.error);
  await log("enquiry.close", num(fd, "id"), `${status}: ${reason}`);
  return done(status === "cancelled" ? "Cancelled" : "Closed");
}

export async function reopenEnquiryAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const days = await setting("enquiry_days", 7);
  const r = await exec("UPDATE sky_enquiries SET status = 'open', closed_at = NULL, close_reason = NULL, expires_at = DATE_ADD(NOW(), INTERVAL ? DAY) WHERE id = ? AND status IN ('expired','closed','cancelled') AND picks_count < max_picks", [days, id]);
  if (!r.affectedRows) return res(false, "This enquiry can't be reopened.");
  await logEvent(id, "reopened", null, "by staff");
  const n = await autoOffer(id);
  await log("enquiry.reopen", id, `${n} offer(s)`);
  return done(`Reopened and offered to ${n} partner(s)`);
}

export async function saveCategoryAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const key = field(fd, "cat_key").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 40);
  const label = field(fd, "label").slice(0, 80);
  if (!key || !label) return res(false, "Give the category a key and a name.");
  const types = field(fd, "partner_types").toLowerCase().split(",").map((x) => x.trim()).filter(Boolean).join(",").slice(0, 255);
  await exec(
    "INSERT INTO sky_enquiry_categories (cat_key, label, partner_types, pick_credits, is_active, sort_order) VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE label = VALUES(label), partner_types = VALUES(partner_types), pick_credits = VALUES(pick_credits), is_active = VALUES(is_active), sort_order = VALUES(sort_order)",
    [key, label, types, Math.max(1, Math.min(20, num(fd, "pick_credits") || 1)), field(fd, "is_active") === "0" ? 0 : 1, num(fd, "sort_order") || 50],
  );
  await log("enquiry.category", key, label);
  return done("Category saved");
}

export async function savePlanQuotaAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const key = field(fd, "plan_key").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 30);
  const label = field(fd, "label").slice(0, 60);
  if (!key || !label) return res(false, "Give the plan a key and a name.");
  await exec(
    "INSERT INTO sky_enquiry_plan_quota (plan_key, label, monthly_picks, priority, sort_order) VALUES (?, ?, ?, ?, 50) ON DUPLICATE KEY UPDATE label = VALUES(label), monthly_picks = VALUES(monthly_picks), priority = VALUES(priority)",
    [key, label, Math.max(0, Math.min(100000, num(fd, "monthly_picks"))), Math.max(0, Math.min(100, num(fd, "priority"))) ],
  );
  await log("enquiry.plan_quota", key, `${num(fd, "monthly_picks")} picks/month`);
  return done("Plan quota saved — it applies from the next month (or use “give credits” for now)");
}

export async function saveSettingAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const key = field(fd, "setting_key");
  const v = field(fd, "setting_value");
  if (!(await one("SELECT setting_key FROM sky_enquiry_settings WHERE setting_key = ?", [key]))) return res(false, "Unknown setting.");
  if (!/^\d{1,6}$/.test(v)) return res(false, "Type a whole number.");
  await exec("UPDATE sky_enquiry_settings SET setting_value = ? WHERE setting_key = ?", [v, key]);
  await log("enquiry.setting", key, v);
  return done("Setting saved");
}

export async function savePartnerAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const role = field(fd, "partner_role").toLowerCase().replace(/[^a-z_]/g, "") || "pro";
  const id = num(fd, "partner_id");
  const name = field(fd, "display_name").slice(0, 120);
  if (!id || !name) return res(false, "A partner needs an id and a name.");
  const list = (k: string) => field(fd, k).split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  await upsertPartner({ role, id, name, type: field(fd, "partner_type").toLowerCase().slice(0, 40), categories: list("categories"), states: list("states"), cities: list("cities"), planKey: field(fd, "plan_key") || "free", rating: Math.max(0, Math.min(5, Number(field(fd, "rating")) || 0)), maxOpen: Math.max(1, Math.min(500, num(fd, "max_open") || 10)), active: field(fd, "is_active") !== "0" });
  await log("enquiry.partner", `${role}:${id}`, name);
  return done("Partner saved");
}

export async function grantCreditsAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const p = partnerOf(fd);
  const n = Math.round(Number(field(fd, "credits")));
  if (!p || !Number.isFinite(n) || n === 0) return res(false, "Pick a partner and a number of credits.");
  await grantCredits(p, n);
  await log("enquiry.credits", `${p.role}:${p.id}`, `${n > 0 ? "+" : ""}${n} this month`);
  return done(`${n > 0 ? "Gave" : "Took"} ${Math.abs(n)} credit(s)`);
}
