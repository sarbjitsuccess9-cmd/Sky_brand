"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import type { ActionResult } from "@/features/admin/types";
import { notify } from "@/features/notifications/notify";
import { field } from "@/lib/utils";

// Admin management writes for the franchise / B2B / retail chains. They change status and commercial terms only, never identity or login columns.

const ok = (message: string): ActionResult => ({ ok: true, message, ts: Date.now() });
const fail = (message: string): ActionResult => ({ ok: false, message, ts: Date.now() });
const dec = (fd: FormData, k: string, max: number): number | null => {
  const raw = String(fd.get(k) ?? "").replace(/,/g, "").trim();
  if (raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 && n <= max ? n : NaN;
};

export async function setFranchiseStatusAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("network", "edit");
  const id = Number(field(fd, "id"));
  const status = field(fd, "status");
  const reason = field(fd, "reason");
  if (!["approved", "rejected", "suspended", "pending"].includes(status)) return fail("Unknown status.");
  if (["rejected", "suspended"].includes(status) && reason.length < 5) return fail("Give a reason — the franchise partner sees it.");
  const before = await one<{ approval_status: string; franchise_name: string | null }>("SELECT approval_status, franchise_name FROM f_distributor_list WHERE id = ?", [id]);
  if (!before) return fail("Franchise partner not found.");
  await exec(
    `UPDATE f_distributor_list SET approval_status = ?, approval_date = IF(? = 'approved', NOW(), approval_date), rejection_reason = ?,
            is_verified = IF(? = 'approved', 1, is_verified), verification_date = IF(? = 'approved', NOW(), verification_date), verified_by = IF(? = 'approved', ?, verified_by)
      WHERE id = ?`,
    [status, status, ["rejected", "suspended"].includes(status) ? reason : null, status, status, status, `staff:${s.uid}`, id]);
  await audit({ action: "franchise.status", module: "network", targetType: "franchise", targetId: String(id), detail: `${before.approval_status} → ${status}${reason ? `: ${reason}` : ""}`, before: { status: before.approval_status }, after: { status } });
  await notify({
    to: { role: "franchise", id }, topic: "account", kind: "approval",
    title: status === "approved" ? "Your franchise is approved" : status === "pending" ? "Your franchise is back in review" : status === "suspended" ? "Your franchise account is paused" : "Your franchise application was not approved",
    body: reason || undefined, link: "/franchise", importance: "high",
  });
  revalidatePath("/admin/franchise", "layout");
  return ok(`Marked ${status}.`);
}

export async function saveFranchiseTermsAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("network", "edit");
  const id = Number(field(fd, "id"));
  const royalty = dec(fd, "royalty_percentage", 100);
  const target = dec(fd, "minimum_monthly_target", 1e11);
  const limit = dec(fd, "credit_limit", 1e11);
  const deposit = dec(fd, "security_deposit", 1e11);
  if ([royalty, target, limit, deposit].some((n) => Number.isNaN(n))) return fail("Use plain positive numbers (royalty is a percentage up to 100).");
  const territory = field(fd, "franchise_territory").slice(0, 100);
  const cities = field(fd, "territory_cities").slice(0, 4000);
  const states = field(fd, "territory_states").slice(0, 4000);
  const pins = field(fd, "territory_pincodes").slice(0, 4000);
  const agreementUntil = field(fd, "agreement_valid_until");
  if (agreementUntil && !/^\d{4}-\d{2}-\d{2}$/.test(agreementUntil)) return fail("Agreement end date should look like 2027-03-31.");
  const before = await one<Record<string, unknown>>("SELECT royalty_percentage, minimum_monthly_target, credit_limit, security_deposit, franchise_territory, territory_cities, territory_states, territory_pincodes, agreement_valid_until FROM f_distributor_list WHERE id = ?", [id]);
  if (!before) return fail("Franchise partner not found.");
  await exec(
    `UPDATE f_distributor_list SET royalty_percentage = ?, minimum_monthly_target = ?, credit_limit = ?, security_deposit = ?, franchise_territory = ?,
            territory_cities = ?, territory_states = ?, territory_pincodes = ?, agreement_valid_until = ? WHERE id = ?`,
    [royalty, target, limit, deposit, territory || null, cities || null, states || null, pins || null, agreementUntil || null, id]);
  await audit({ action: "franchise.terms", module: "network", targetType: "franchise", targetId: String(id), detail: "Territory, targets and commission terms updated", before, after: { royalty, target, limit, deposit, territory, cities, states, pins, agreementUntil } });
  revalidatePath("/admin/franchise", "layout");
  return ok("Terms saved.");
}

export async function setSellerActiveAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("sellers", "edit");
  const kind = field(fd, "kind");
  const id = Number(field(fd, "id"));
  const active = field(fd, "active") === "1";
  const verify = field(fd, "verify");
  if (kind === "vendor") {
    const r = await exec("UPDATE vendor_list SET status = ? WHERE id = ? AND delete_flag = 0", [active ? 1 : 0, id]);
    if (!r.affectedRows) return fail("Seller not found.");
  } else if (kind === "retailer") {
    const r = verify
      ? await exec("UPDATE b_vendor_list SET is_verified = ? WHERE id = ?", [verify === "1" ? 1 : 0, id])
      : await exec("UPDATE b_vendor_list SET is_active = ? WHERE id = ?", [active ? 1 : 0, id]);
    if (!r.affectedRows) return fail("Seller not found.");
  } else return fail("Unknown seller type.");
  await audit({ action: verify ? "seller.verify" : active ? "seller.activate" : "seller.pause", module: "sellers", targetType: kind, targetId: String(id), detail: verify ? `verified = ${verify}` : `active = ${active}` });
  if (!verify) await notify({ to: { role: kind, id }, topic: "account", title: active ? "Your seller account is active again" : "Your seller account is paused", link: "/seller", importance: "high" });
  revalidatePath("/admin/b2b", "layout"); revalidatePath("/admin/b2c", "layout");
  return ok(verify ? "Verification updated." : active ? "Seller is active." : "Seller paused.");
}
