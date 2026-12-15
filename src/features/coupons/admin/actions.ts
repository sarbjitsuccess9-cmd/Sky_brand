"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { exec, one, query } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { clearFlagCache } from "@/features/admin/flags";
import { field } from "@/lib/utils";
import type { ActionResult } from "@/features/admin/types";
import { KINDS, SCOPES, joinCsv, normCode, type CouponKind } from "../types";
import { extendGrant, grantPlan, planOnSale, revokeGrant } from "../grants";
import { extendEnd, lapseNow, restoreNow, runPlanExpiry, runSummary } from "../expiry";
import { cleanToken, newToken } from "../links";

// Every action: requirePermission("coupons" | "plans", edit/delete) first, validate, write, audit(), return a toast message.
const ok = (message: string): ActionResult => {
  revalidatePath("/admin", "layout");
  return { ok: true, message, ts: Date.now() };
};
const fail = (message: string): ActionResult => ({ ok: false, message, ts: Date.now() });
const num = (fd: FormData, k: string): number | null => {
  const v = field(fd, k).replace(/,/g, "");
  if (v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
};
const dt = (v: string): string | null => {
  if (!v) return null;
  const m = v.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
  return m ? `${m[1]} ${m[2]}:00` : /^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v} 00:00:00` : null;
};
const list = (fd: FormData, k: string) => fd.getAll(k).map((v) => String(v).trim()).filter(Boolean);
const PLAN_KEYS = ["starter", "spark", "ignite", "ascend", "summit", "titan", "empire", "growth", "accelerator", "enterprise"];

type Parsed = { error: string } | { error?: undefined; v: Record<string, unknown>; id: number };

function parseCoupon(fd: FormData, codeOverride?: string): Parsed {
  const kind = field(fd, "kind") as CouponKind;
  if (!KINDS.includes(kind)) return { error: "Choose what the coupon does." };
  const title = field(fd, "title").slice(0, 160);
  if (!title) return { error: "Give the coupon a short name (people see it)." };
  const code = codeOverride ?? normCode(field(fd, "code"));
  if (!code || code.length < 3) return { error: "The code needs at least 3 letters or numbers." };
  const value = num(fd, "value");
  if (value === null || Number.isNaN(value) || value < 0) return { error: kind === "percent" ? "Enter the percent off." : kind === "flat" ? "Enter the rupees off." : kind === "free_days" ? "Enter the number of free days." : "Value must be a number (use 0 for upgrades)." };
  if (kind === "percent" && (value <= 0 || value > 100)) return { error: "Percent must be between 1 and 100." };
  if (kind === "flat" && value <= 0) return { error: "Flat discount must be more than 0." };
  if (kind === "free_days" && (!Number.isInteger(value) || value < 1 || value > 730)) return { error: "Free days: a whole number from 1 to 730." };
  const upgrade = field(fd, "upgrade_plan");
  if (kind === "upgrade" && !PLAN_KEYS.includes(upgrade)) return { error: "Choose the plan the buyer gets for free." };
  const scopes = list(fd, "scopes").filter((s) => (SCOPES as readonly string[]).includes(s));
  if (!scopes.length) return { error: "Tick at least one place the coupon works." };
  if ((kind === "free_days" || kind === "upgrade") && scopes.some((s) => s !== "plan_purchase" && s !== "renewal")) return { error: "Free days and upgrades only work on plan purchases and renewals." };
  const maxD = num(fd, "max_discount");
  const minA = num(fd, "min_amount") ?? 0;
  const usage = num(fd, "usage_limit");
  const per = num(fd, "per_user_limit") ?? 1;
  if ([maxD, minA, usage, per].some((n) => n !== null && Number.isNaN(n))) return { error: "Limits must be numbers." };
  if ((maxD ?? 0) < 0 || minA < 0 || (usage ?? 1) < 1 || per < 0 || !Number.isInteger(per)) return { error: "Limits can't be negative (usage limit at least 1; per-person 0 = no limit)." };
  const starts = dt(field(fd, "starts_at"));
  const expires = dt(field(fd, "expires_at"));
  if (starts && expires && expires <= starts) return { error: "The end must be after the start." };
  const ownerRole = field(fd, "owner_role");
  const ownerId = num(fd, "owner_id");
  const ownerPct = num(fd, "owner_percent");
  if (ownerRole && (!ownerId || Number.isNaN(ownerId))) return { error: "Referral coupons need the owner's id." };
  if (ownerPct != null && (Number.isNaN(ownerPct) || ownerPct < 0 || ownerPct > 50)) return { error: "Commission must be between 0 and 50 percent." };
  const status = field(fd, "status");
  return {
    id: Number(field(fd, "id")) || 0,
    v: {
      code, title, description: field(fd, "description").slice(0, 500) || null, kind, value, max_discount: kind === "percent" ? maxD : null, min_amount: minA,
      upgrade_plan: kind === "upgrade" ? upgrade : null, scopes: scopes.join(","), plan_ids: joinCsv(list(fd, "plan_ids")), category_ids: joinCsv(field(fd, "category_ids").split(/[,\s]+/).filter((x) => /^\d+$/.test(x))),
      product_ids: joinCsv(field(fd, "product_ids").split(/[,\s]+/).filter((x) => /^\d+$/.test(x))), user_types: joinCsv(list(fd, "user_types")), states: joinCsv(field(fd, "states").split(",")),
      first_purchase_only: fd.get("first_purchase_only") ? 1 : 0, usage_limit: usage, per_user_limit: per, starts_at: starts, expires_at: expires, stackable: fd.get("stackable") ? 1 : 0,
      stack_group: field(fd, "stack_group").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40) || null, priority: Math.round(num(fd, "priority") ?? 100) || 100,
      auto_apply: fd.get("auto_apply") ? 1 : 0, claim_required: fd.get("claim_required") ? 1 : 0, owner_role: ownerRole || null, owner_id: ownerRole ? ownerId : null,
      owner_percent: ownerRole ? ownerPct : null, campaign: field(fd, "campaign").slice(0, 80) || null, variant: field(fd, "variant").slice(0, 20) || null,
      status: ["active", "paused", "archived"].includes(status) ? status : "active",
    },
  };
}

const COLS = ["code", "title", "description", "kind", "value", "max_discount", "min_amount", "upgrade_plan", "scopes", "plan_ids", "category_ids", "product_ids", "user_types", "states", "first_purchase_only", "usage_limit", "per_user_limit", "starts_at", "expires_at", "stackable", "stack_group", "priority", "auto_apply", "claim_required", "owner_role", "owner_id", "owner_percent", "campaign", "variant", "status"] as const;

export async function saveCouponAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("coupons", "edit");
  const p = parseCoupon(fd);
  if (p.error) return fail(p.error);
  const v = p.v;
  const dup = await one<{ id: number }>("SELECT id FROM sky_coupons WHERE code = ? AND id <> ? AND deleted_at IS NULL", [v.code, p.id]);
  if (dup) return fail(`The code ${v.code} already exists. Codes are unique.`);
  if (p.id) {
    const before = await one<Record<string, unknown>>("SELECT * FROM sky_coupons WHERE id = ?", [p.id]);
    if (!before) return fail("Coupon not found.");
    await exec(`UPDATE sky_coupons SET ${COLS.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`, [...COLS.map((c) => v[c]), p.id]);
    await audit({ action: "coupon.update", module: "coupons", targetType: "coupon", targetId: p.id, detail: `${v.code} updated`, before: { status: before.status, value: before.value, kind: before.kind, expires_at: before.expires_at }, after: { status: v.status, value: v.value, kind: v.kind, expires_at: v.expires_at } });
    return ok(`${v.code} saved.`);
  }
  const r = await exec(`INSERT INTO sky_coupons (${COLS.join(", ")}, created_by) VALUES (${COLS.map(() => "?").join(", ")}, ?)`, [...COLS.map((c) => v[c]), s.uid]);
  await audit({ action: "coupon.create", module: "coupons", targetType: "coupon", targetId: r.insertId, detail: `${v.code} · ${v.kind} ${v.value}`, after: { kind: v.kind, value: v.value, scopes: v.scopes } });
  return ok(`${v.code} is live. Share it or tick "auto-apply" to run it as a campaign.`);
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const randCode = (n: number) => Array.from(randomBytes(n), (b) => ALPHABET[b % ALPHABET.length]).join("");

export async function bulkGenerateAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("coupons", "edit");
  const count = Math.round(num(fd, "count") ?? 0);
  if (!Number.isInteger(count) || count < 1 || count > 500) return fail("Make between 1 and 500 codes at a time.");
  const prefix = normCode(field(fd, "prefix")).slice(0, 12);
  const name = field(fd, "batch_name").slice(0, 120) || `${prefix || "Batch"} × ${count}`;
  // Validate the shared settings once, with a placeholder code.
  const probe = parseCoupon(fd, `${prefix || "X"}TEST`);
  if (probe.error) return fail(probe.error);
  const batch = await exec("INSERT INTO sky_coupon_batches (name, prefix, quantity, created_by) VALUES (?,?,?,?)", [name, prefix || null, count, s.uid]);
  let made = 0;
  for (let i = 0; i < count * 3 && made < count; i++) {
    const code = `${prefix ? `${prefix}-` : ""}${randCode(7)}`;
    const p = parseCoupon(fd, code);
    if (p.error) return fail(p.error);
    const v = { ...p.v, title: String(p.v.title) };
    const r = await exec(`INSERT IGNORE INTO sky_coupons (${COLS.join(", ")}, batch_id, created_by) VALUES (${COLS.map(() => "?").join(", ")}, ?, ?)`, [...COLS.map((c) => v[c]), batch.insertId, s.uid]);
    if (r.affectedRows) made++;
  }
  await exec("UPDATE sky_coupon_batches SET quantity = ? WHERE id = ?", [made, batch.insertId]);
  await audit({ action: "coupon.bulk", module: "coupons", targetType: "batch", targetId: batch.insertId, detail: `${made} codes (${name})` });
  return ok(`${made} codes created. Download them from the batch list as CSV.`);
}

export async function setCouponStatusAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("coupons", "edit");
  const id = Number(field(fd, "id"));
  const status = field(fd, "status");
  if (!["active", "paused", "archived"].includes(status)) return fail("Unknown status.");
  const c = await one<{ code: string; status: string }>("SELECT code, status FROM sky_coupons WHERE id = ? AND deleted_at IS NULL", [id]);
  if (!c) return fail("Coupon not found.");
  await exec("UPDATE sky_coupons SET status = ? WHERE id = ?", [status, id]);
  await audit({ action: "coupon.status", module: "coupons", targetType: "coupon", targetId: id, detail: `${c.code}: ${c.status} → ${status}` });
  return ok(`${c.code} is now ${status}.`);
}

export async function deleteCouponAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("coupons", "delete");
  const id = Number(field(fd, "id"));
  const c = await one<{ code: string; used_count: number }>("SELECT code, used_count FROM sky_coupons WHERE id = ? AND deleted_at IS NULL", [id]);
  if (!c) return fail("Coupon not found.");
  if (Number(c.used_count) > 0) {
    await exec("UPDATE sky_coupons SET status = 'archived' WHERE id = ?", [id]);
    await audit({ action: "coupon.archive", module: "coupons", targetType: "coupon", targetId: id, detail: `${c.code} archived (it has ${c.used_count} redemptions, so it is kept for reports)` });
    return ok(`${c.code} has been used ${c.used_count}×, so it was archived (kept for reports) instead of deleted.`);
  }
  await exec("UPDATE sky_coupons SET deleted_at = NOW(), status = 'archived' WHERE id = ?", [id]);
  await audit({ action: "coupon.delete", module: "coupons", targetType: "coupon", targetId: id, detail: `${c.code} deleted` });
  return ok(`${c.code} deleted.`);
}

/** id / e-mail / mobile → account id for a role. */
export async function resolveAccount(role: string, ident: string): Promise<{ id: number; label: string } | null> {
  const t = ident.trim();
  if (!t) return null;
  const table = role === "customer" ? { t: "client_list", name: "CONCAT(firstname,' ',lastname)", email: "email", mobile: "COALESCE(NULLIF(mobile,''), contact)" } : { t: "eb_vendor_list", name: "name", email: "email", mobile: "mobile" };
  if (t.includes("@")) return one<{ id: number; label: string }>(`SELECT id, ${table.name} AS label FROM ${table.t} WHERE ${table.email} = ? LIMIT 1`, [t.toLowerCase()]);
  const d = t.replace(/\D/g, "");
  if (/^\d{1,7}$/.test(t)) return one<{ id: number; label: string }>(`SELECT id, ${table.name} AS label FROM ${table.t} WHERE id = ? LIMIT 1`, [Number(t)]);
  if (d.length >= 10) return one<{ id: number; label: string }>(`SELECT id, ${table.name} AS label FROM ${table.t} WHERE RIGHT(REGEXP_REPLACE(${table.mobile}, '[^0-9]', ''), 10) = ? LIMIT 1`, [d.slice(-10)]);
  return null;
}

export async function assignCouponAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("coupons", "edit");
  const id = Number(field(fd, "id"));
  const role = field(fd, "role") === "customer" ? "customer" : "entrepreneur";
  const c = await one<{ code: string }>("SELECT code FROM sky_coupons WHERE id = ? AND deleted_at IS NULL", [id]);
  if (!c) return fail("Coupon not found.");
  const idents = field(fd, "who").split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean).slice(0, 200);
  if (!idents.length) return fail("Paste e-mails, mobile numbers or ids (one per line).");
  let given = 0;
  const missing: string[] = [];
  for (const i of idents) {
    const a = await resolveAccount(role, i);
    if (!a) {
      missing.push(i);
      continue;
    }
    const r = await exec("INSERT IGNORE INTO sky_coupon_claims (coupon_id, user_role, user_id, source, created_by) VALUES (?,?,?, 'admin', ?)", [id, role, a.id, s.uid]);
    given += r.affectedRows;
  }
  await audit({ action: "coupon.assign", module: "coupons", targetType: "coupon", targetId: id, detail: `${c.code} given to ${given} ${role}(s)${missing.length ? `, ${missing.length} not found` : ""}` });
  return ok(`${c.code} given to ${given} ${role}${given === 1 ? "" : "s"}${missing.length ? `. Not found: ${missing.slice(0, 5).join(", ")}${missing.length > 5 ? "…" : ""}` : ""}.`);
}

export async function removeClaimAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("coupons", "edit");
  const r = await exec("DELETE FROM sky_coupon_claims WHERE id = ?", [Number(field(fd, "id"))]);
  await audit({ action: "coupon.unassign", module: "coupons", targetType: "coupon", targetId: Number(field(fd, "coupon_id")) || null, detail: "Removed a claim" });
  return r.affectedRows ? ok("Removed.") : fail("Not found.");
}

/* ── Links ───────────────────────────────────────────────────────────────────────────────── */
export async function createLinkAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("coupons", "edit");
  const kind = field(fd, "kind");
  if (!["coupon", "grant", "free_months"].includes(kind)) return fail("Choose what the link gives.");
  const label = field(fd, "label").slice(0, 160);
  if (!label) return fail("Give the link a name so you can find it later.");
  let couponId: number | null = null;
  let grantPlanId: string | null = null;
  let days: number | null = null;
  let months: number | null = null;
  const role = kind === "coupon" && field(fd, "target_role") === "customer" ? "customer" : "entrepreneur";
  if (kind === "coupon") {
    const c = await one<{ id: number }>("SELECT id FROM sky_coupons WHERE code = ? AND deleted_at IS NULL", [normCode(field(fd, "coupon_code"))]);
    if (!c) return fail("That coupon code doesn't exist. Create the coupon first.");
    couponId = c.id;
  } else {
    grantPlanId = field(fd, "grant_plan") || null;
    if (kind === "grant") {
      if (!grantPlanId || !(await planOnSale(grantPlanId))) return fail("Choose the plan to give.");
      days = Math.round(num(fd, "grant_days") ?? 0);
      if (!(days >= 1 && days <= 730)) return fail("Days of access: 1 to 730.");
    } else {
      if (grantPlanId && !(await planOnSale(grantPlanId))) return fail("That plan isn't available.");
      months = Math.round(num(fd, "free_months") ?? 0);
      if (!(months >= 1 && months <= 24)) return fail("Free months: 1 to 24.");
    }
  }
  const audience = ["anyone", "user", "segment"].includes(field(fd, "audience")) ? field(fd, "audience") : "anyone";
  let targetUser: number | null = null;
  let targetEmail: string | null = null;
  let targetMobile: string | null = null;
  if (audience === "user") {
    const ident = field(fd, "target");
    if (!ident) return fail("Enter the person's e-mail, mobile number or id.");
    const a = await resolveAccount(role, ident);
    if (a) targetUser = a.id;
    else if (ident.includes("@")) targetEmail = ident.toLowerCase();
    else if (ident.replace(/\D/g, "").length >= 10) targetMobile = ident.replace(/\D/g, "").slice(-10);
    else return fail("We couldn't find that person. Use their e-mail or mobile number — the link will wait for them to sign up.");
    if (a) {
      const e = await one<{ email: string }>(`SELECT email FROM ${role === "customer" ? "client_list" : "eb_vendor_list"} WHERE id = ?`, [a.id]);
      targetEmail = e?.email?.toLowerCase() ?? null;
    }
  }
  const uses = num(fd, "uses_limit");
  if (uses != null && (Number.isNaN(uses) || uses < 1)) return fail("Uses must be 1 or more (leave empty for unlimited).");
  const starts = dt(field(fd, "starts_at"));
  const expires = dt(field(fd, "expires_at"));
  if (starts && expires && expires <= starts) return fail("The end must be after the start.");
  let token = cleanToken(field(fd, "token")) || newToken();
  if (token.length < 4) return fail("A custom link name needs at least 4 letters or numbers.");
  if (await one("SELECT id FROM sky_coupon_links WHERE token = ?", [token])) {
    if (field(fd, "token")) return fail("That link name is taken. Pick another.");
    token = newToken();
  }
  const r = await exec(
    `INSERT INTO sky_coupon_links (token, label, kind, coupon_id, grant_plan, grant_days, free_months, after_action, target_role, audience, target_user_id, target_email, target_mobile,
       seg_plans, seg_states, seg_joined_days, uses_limit, starts_at, expires_at, note, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [token, label, kind, couponId, grantPlanId, days, months, field(fd, "after_action") === "revert" ? "revert" : "ask_pay", role, audience, targetUser, targetEmail, targetMobile,
      audience === "segment" ? joinCsv(list(fd, "seg_plans")) : null, audience === "segment" ? joinCsv(field(fd, "seg_states").split(",")) : null, audience === "segment" ? num(fd, "seg_joined_days") : null,
      uses, starts, expires, field(fd, "note").slice(0, 400) || null, s.uid],
  );
  await audit({ action: "coupon.link.create", module: "coupons", targetType: "link", targetId: r.insertId, detail: `${label} · ${kind}${days ? ` ${days}d ${grantPlanId}` : ""}${months ? ` ${months}mo free` : ""} · ${audience}` });
  return ok(`Link ready: /c/${token}`);
}

export async function setLinkStatusAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("coupons", "edit");
  const id = Number(field(fd, "id"));
  const status = field(fd, "status");
  if (!["active", "paused", "revoked"].includes(status)) return fail("Unknown status.");
  const l = await one<{ label: string; token: string }>("SELECT label, token FROM sky_coupon_links WHERE id = ?", [id]);
  if (!l) return fail("Link not found.");
  await exec("UPDATE sky_coupon_links SET status = ? WHERE id = ?", [status, id]);
  await audit({ action: `coupon.link.${status}`, module: "coupons", targetType: "link", targetId: id, detail: `${l.label} (/c/${l.token}) → ${status}` });
  return ok(`Link ${status === "revoked" ? "revoked — it no longer works" : status === "paused" ? "paused" : "is active again"}.`);
}

/* ── Grants (by hand) ────────────────────────────────────────────────────────────────────── */
export async function grantNowAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("coupons", "edit");
  const a = await resolveAccount("entrepreneur", field(fd, "who"));
  if (!a) return fail("No business found with that e-mail, mobile number or id.");
  const kind = field(fd, "kind") === "free_months" ? "free_months" : "grant";
  const r = await grantPlan({
    entrepreneurId: a.id,
    planId: field(fd, "plan"),
    days: kind === "grant" ? Math.round(num(fd, "days") ?? 0) : undefined,
    months: kind === "free_months" ? Math.round(num(fd, "months") ?? 0) : undefined,
    kind,
    source: "admin",
    afterAction: field(fd, "after_action") === "revert" ? "revert" : "ask_pay",
    createdBy: s.uid,
    note: field(fd, "note").slice(0, 300) || "Granted by staff",
  });
  if (!r.ok) return fail(r.error);
  await audit({ action: "plan.grant", module: "coupons", targetType: "entrepreneur", targetId: a.id, detail: `${r.planName} until ${r.until} (${kind}) for ${a.label}` });
  return ok(`${r.planName} granted to ${a.label} until ${r.until}.`);
}

export async function extendGrantAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("coupons", "edit");
  const id = Number(field(fd, "id"));
  const r = await extendGrant(id, Math.round(num(fd, "days") ?? 0), s.uid);
  if (!r.ok) return fail(r.error ?? "Couldn't extend.");
  await audit({ action: "plan.grant.extend", module: "coupons", targetType: "grant", targetId: id, detail: `Extended → ${r.until}` });
  return ok(`Extended — now runs until ${r.until}.`);
}

export async function revokeGrantAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("coupons", "delete");
  const id = Number(field(fd, "id"));
  const r = await revokeGrant(id);
  if (!r.ok) return fail(r.error ?? "Couldn't revoke.");
  await audit({ action: "plan.grant.revoke", module: "coupons", targetType: "grant", targetId: id, detail: `Revoked (${r.outcome})` });
  return ok(r.outcome === "reverted" ? "Grant revoked — they're back on their earlier plan." : r.outcome === "lapsed" ? "Grant revoked — moved to the downgrade plan." : "Grant revoked.");
}

/* ── Plan expiry overrides + settings (module "plans") ──────────────────────────────────── */
export async function extendPlanAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("plans", "edit");
  const id = Number(field(fd, "id"));
  const r = await extendEnd(id, Math.round(num(fd, "days") ?? 0));
  if (!r.ok) return fail(r.error ?? "Couldn't extend.");
  await audit({ action: "plan.expiry.extend", module: "plans", targetType: "entrepreneur", targetId: id, detail: `End date → ${r.until}` });
  return ok(`Plan now ends ${r.until}.`);
}

export async function restorePlanAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("plans", "edit");
  const id = Number(field(fd, "id"));
  const r = await restoreNow(id, Math.round(num(fd, "days") ?? 30), field(fd, "plan") || undefined);
  if (!r.ok) return fail(r.error ?? "Couldn't restore.");
  await audit({ action: "plan.expiry.restore", module: "plans", targetType: "entrepreneur", targetId: id, detail: `Restored for ${field(fd, "days") || 30} days` });
  return ok("Plan switched back on.");
}

export async function lapseNowAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("plans", "edit");
  const id = Number(field(fd, "id"));
  const done = await lapseNow(id, "admin", undefined, null, s.uid);
  if (!done) return fail("Nothing to downgrade (already downgraded or on the downgrade plan).");
  await audit({ action: "plan.expiry.downgrade", module: "plans", targetType: "entrepreneur", targetId: id, detail: "Downgraded now by staff" });
  return ok("Account moved to the downgrade plan.");
}

export async function saveExpirySettingsAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("plans", "edit");
  const grace = Math.round(num(fd, "plan_grace_days") ?? NaN);
  const banner = Math.round(num(fd, "plan_banner_days") ?? NaN);
  const to = field(fd, "plan_downgrade_to");
  const rate = Math.round(num(fd, "coupon_rate_limit") ?? NaN);
  if (!(grace >= 0 && grace <= 60)) return fail("Grace period: 0 to 60 days.");
  if (!(banner >= 1 && banner <= 60)) return fail("Show the banner from 1 to 60 days before the end.");
  if (!(rate >= 3 && rate <= 200)) return fail("Coupon tries per 10 minutes: 3 to 200.");
  if (!(await one("SELECT plan_id FROM subscription_plans WHERE plan_id = ? AND plan_type = 'eb_vendor'", [to]))) return fail("Choose a plan to downgrade to.");
  for (const [k, v] of [["plan_grace_days", grace], ["plan_banner_days", banner], ["plan_downgrade_to", to], ["coupon_rate_limit", rate]] as const) {
    await exec("INSERT INTO settings (`key`, `value`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)", [k, String(v)]);
  }
  clearFlagCache();
  await audit({ action: "plan.expiry.settings", module: "plans", detail: `grace ${grace}d · banner ${banner}d · downgrade to ${to} · coupon tries ${rate}/10min` });
  return ok("Saved.");
}

export async function runExpiryNowAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("plans", "edit");
  const only = Number(field(fd, "only")) || undefined;
  const r = await runPlanExpiry({ only });
  await audit({ action: "plan.expiry.run", module: "plans", detail: `${only ? `account ${only}: ` : ""}${runSummary(r)}` });
  return ok(runSummary(r));
}

/** Used by queries to find the entrepreneur for a grant form: returns plan choices. */
export async function salePlans() {
  return query<{ plan_id: string; plan_name: string }>("SELECT s.plan_id, s.plan_name FROM subscription_plans s JOIN sky_plan_details d ON d.plan_id = s.plan_id WHERE s.plan_type = 'eb_vendor' AND s.is_active = 1 ORDER BY d.sort_order");
}
