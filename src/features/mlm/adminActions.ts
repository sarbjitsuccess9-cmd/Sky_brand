"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import type { ActionResult } from "@/features/admin/types";
import { adjustWallet, runOrderCommission, settleWithdrawal } from "./engine";
import { findMemberByCode } from "./queries";
import { requirePermission } from "@/features/admin/access";

// Staff actions for /admin/mlm.
const res = (ok: boolean, message: string): ActionResult => ({ ok, message, ts: Date.now() });
const done = (m: string) => {
  revalidatePath("/admin/mlm");
  return res(true, m);
};

export async function settleWithdrawalAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("network", "edit");
  const v = z.object({ id: z.coerce.number().int().positive(), status: z.enum(["approved", "paid", "rejected"]), reference: z.string().trim().max(100).optional(), note: z.string().trim().max(255).optional() }).safeParse({
    id: fd.get("id"),
    status: fd.get("status"),
    reference: fd.get("reference") ?? undefined,
    note: fd.get("note") ?? undefined,
  });
  if (!v.success) return res(false, "Check the withdrawal details.");
  if (v.data.status === "paid" && !v.data.reference) return res(false, "Add the UTR / transaction reference before marking it paid.");
  if (v.data.status === "rejected" && !v.data.note) return res(false, "Tell the member why it was rejected.");
  return done(await settleWithdrawal(v.data.id, v.data.status, s.uid, v.data.reference, v.data.note));
}

export async function reviewMlmProductAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("network", "edit");
  const v = z.object({ id: z.coerce.number().int().positive(), approved: z.enum(["1", "0"]) }).safeParse({ id: fd.get("id"), approved: fd.get("approved") });
  if (!v.success) return res(false, "Choose approve or hide.");
  const r = await exec("UPDATE sky_product_channels SET approved = ? WHERE product_id = ? AND channel = 'mlm_special'", [Number(v.data.approved), v.data.id]);
  return r.affectedRows ? done(v.data.approved === "1" ? "Approved — it's live in the MLM shop." : "Hidden from the MLM shop.") : res(false, "Product not found.");
}

/** Staff confirm an MLM order (e.g. cash collected) — this is when commission is paid out for COD orders. */
export async function confirmMlmOrderAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("network", "edit");
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id) || id <= 0) return res(false, "Order not found.");
  const o = await one<{ status: number }>("SELECT o.status FROM order_list o JOIN mlm_orders mo ON mo.order_id = o.id WHERE o.id = ?", [id]);
  if (!o) return res(false, "Not an MLM order.");
  if (Number(o.status) === 5 || Number(o.status) === 6) return res(false, "Cancelled or returned orders don't earn commission.");
  await exec("UPDATE order_list SET payment_status = 'paid', status = GREATEST(status, 1) WHERE id = ?", [id]);
  await exec("INSERT INTO order_status_log (order_id, status, notes, created_by) VALUES (?, '1', 'Payment confirmed by Sky team', ?)", [id, s.uid]);
  const r = await runOrderCommission(id);
  return done(r.message);
}

export async function updateServiceStepAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("network", "edit");
  const v = z.object({ id: z.coerce.number().int().positive(), step: z.string().trim().min(2).max(160), status: z.enum(["pending", "in_progress", "done", "cancelled"]), note: z.string().trim().max(255).optional() }).safeParse({
    id: fd.get("id"),
    step: fd.get("step"),
    status: fd.get("status"),
    note: fd.get("note") ?? undefined,
  });
  if (!v.success) return res(false, "Describe the step.");
  await exec("UPDATE mlm_service_tracking SET step = ?, status = ?, note = ? WHERE id = ?", [v.data.step, v.data.status, v.data.note || null, v.data.id]);
  return done("Service progress updated — the member sees it on their order.");
}

export async function adjustWalletAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("network", "edit");
  const v = z.object({ code: z.string().trim().min(2), amount: z.coerce.number().refine((n) => n !== 0, "Amount can't be 0").refine((n) => Math.abs(n) <= 1_000_000), note: z.string().trim().min(4, "Explain the adjustment").max(255) }).safeParse({
    code: fd.get("code"),
    amount: fd.get("amount"),
    note: fd.get("note"),
  });
  if (!v.success) return res(false, v.error.issues[0]?.message ?? "Check the adjustment.");
  const m = await findMemberByCode(v.data.code);
  if (!m) return res(false, "No member with that ID.");
  await adjustWallet(m.id, Math.round(v.data.amount * 100) / 100, v.data.note, s.uid);
  return done(`Wallet of ${m.name} adjusted by ₹${v.data.amount}.`);
}

const PlanInput = z.object({
  label: z.string().trim().min(3).max(80),
  plan_type: z.enum(["binary", "unilevel", "matrix", "hybrid"]),
  daily_cap: z.string().trim().optional(),
  cap_rule: z.enum(["carry", "flush"]),
  placement: z.enum(["auto", "manual"]),
  first_pair_ratio: z.string().trim().regex(/^1:\d+(\.\d+)?$/, "First pair ratio looks like 1:2"),
  pay_on: z.enum(["small", "large"]),
  spill_after_directs: z.coerce.number().int().min(0).max(50),
  leader_coupon_max_percent: z.coerce.number().min(0).max(100),
  leader_coupon_max_active: z.coerce.number().int().min(0).max(50),
  leader_min_team: z.coerce.number().int().min(0).max(100000),
});

/** Plan rules (mlm_plan_settings). The engine calculates the money-legs binary plan (payout.ts); everything here applies to the next commission run. */
export async function savePlanAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("network", "edit");
  const v = PlanInput.safeParse({
    label: fd.get("label"), plan_type: fd.get("plan_type"), daily_cap: fd.get("daily_cap") ?? "", cap_rule: fd.get("cap_rule"), placement: fd.get("placement"),
    first_pair_ratio: fd.get("first_pair_ratio"), pay_on: fd.get("pay_on"), spill_after_directs: fd.get("spill_after_directs"), leader_coupon_max_percent: fd.get("leader_coupon_max_percent"),
    leader_coupon_max_active: fd.get("leader_coupon_max_active"), leader_min_team: fd.get("leader_min_team"),
  });
  if (!v.success) return res(false, v.error.issues[0]?.message ?? "Check the plan fields.");
  if (v.data.plan_type !== "binary") return res(false, "Only the binary plan is calculated today — the other types are reserved.");
  const cap = v.data.daily_cap ? Number(v.data.daily_cap) : null;
  if (cap !== null && (!Number.isFinite(cap) || cap <= 0)) return res(false, "Daily cap must be a positive amount, or empty for no cap.");
  await exec(
    `UPDATE mlm_plan_settings SET label = ?, plan_type = ?, daily_cap = ?, cap_rule = ?, direct_eligible = ?, spill_eligible = ?, placement = ?, first_pair_ratio = ?, pay_on = ?,
       spill_after_directs = ?, personal_counts = ?, leader_coupons = ?, leader_coupon_max_percent = ?, leader_coupon_max_active = ?, leader_min_team = ? WHERE plan_key = 'sky_binary'`,
    [v.data.label, v.data.plan_type, cap, v.data.cap_rule, fd.get("direct_eligible") ? 1 : 0, fd.get("spill_eligible") ? 1 : 0, v.data.placement, v.data.first_pair_ratio, v.data.pay_on,
      v.data.spill_after_directs, fd.get("personal_counts") ? 1 : 0, fd.get("leader_coupons") ? 1 : 0, v.data.leader_coupon_max_percent, v.data.leader_coupon_max_active, v.data.leader_min_team],
  );
  revalidatePath("/network", "layout");
  return done("Plan rules saved — new commissions use them straight away.");
}

/* ── Product payouts, catalog, requests, coupons ─────────────────────────────────────────────────────────────── */
const money = z.coerce.number().min(0).max(10_000_000);

export async function saveProductPayoutAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("network", "edit");
  const v = z.object({ id: z.coerce.number().int().positive(), binary: money, direct: money, spill: money, kind: z.enum(["single", "combo", "kit", "service"]) }).safeParse({
    id: fd.get("id"), binary: fd.get("binary"), direct: fd.get("direct"), spill: fd.get("spill"), kind: fd.get("kind"),
  });
  if (!v.success) return res(false, "Check the binary, direct and spill amounts.");
  if (v.data.binary <= 0) return res(false, "Every MLM product needs a binary value above 0.");
  // mlm_commission / mlm_direct_bonus are the legacy twins of binary / direct — kept in sync for older screens.
  const r = await exec(
    "UPDATE sky_product_channels SET mlm_binary_value = ?, mlm_direct_income = ?, mlm_spill_income = ?, mlm_commission = ?, mlm_direct_bonus = ?, mlm_kind = ? WHERE product_id = ? AND channel = 'mlm_special'",
    [v.data.binary, v.data.direct, v.data.spill, v.data.binary, v.data.direct || null, v.data.kind, v.data.id],
  );
  return r.affectedRows ? done("Payout values saved — they apply to orders paid from now on.") : res(false, "Product not found.");
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70);
const Item = z.object({
  id: z.coerce.number().int().min(0), name: z.string().trim().min(2).max(160), tagline: z.string().trim().max(255).optional(), image: z.string().trim().max(255).optional(),
  price: z.coerce.number().min(0).max(100_000_000).optional(), extra: z.string().trim().max(80).optional(), extra2: z.string().trim().max(160).optional(),
});

export async function saveCatalogItemAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("network", "edit");
  const table = String(fd.get("table"));
  const v = Item.safeParse({ id: fd.get("id") || 0, name: fd.get("name"), tagline: fd.get("tagline") ?? undefined, image: fd.get("image") ?? undefined, price: fd.get("price") || undefined, extra: fd.get("extra") ?? undefined, extra2: fd.get("extra2") ?? undefined });
  if (!v.success) return res(false, "Check the name and amounts.");
  const d = v.data;
  const active = fd.get("is_active") ? 1 : 0;
  if (table === "services") {
    if (d.id) await exec("UPDATE mlm_services SET name = ?, tagline = ?, image = COALESCE(NULLIF(?, ''), image), price = ?, unit = ?, category = COALESCE(NULLIF(?, ''), category), is_active = ? WHERE id = ?", [d.name, d.tagline || null, d.image ?? "", d.price ?? null, d.extra || null, d.extra2 ?? "", active, d.id]);
    else await exec("INSERT INTO mlm_services (slug, name, tagline, image, price, unit, category, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [`${slug(d.name)}-${Date.now() % 10000}`, d.name, d.tagline || null, d.image || null, d.price ?? null, d.extra || null, d.extra2 || "Growth", active]);
  } else if (table === "models") {
    if (d.price == null) return res(false, "Enter the investment amount.");
    if (d.id) await exec("UPDATE mlm_franchise_models SET name = ?, tagline = ?, image = COALESCE(NULLIF(?, ''), image), investment = ?, margin = ?, territory = ?, is_active = ? WHERE id = ?", [d.name, d.tagline || null, d.image ?? "", d.price, d.extra || null, d.extra2 || null, active, d.id]);
    else await exec("INSERT INTO mlm_franchise_models (slug, name, tagline, image, investment, margin, territory, includes, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, '[]', ?)", [`${slug(d.name)}-${Date.now() % 10000}`, d.name, d.tagline || null, d.image || null, d.price, d.extra || null, d.extra2 || null, active]);
  } else if (table === "packs") {
    if (d.price == null) return res(false, "Enter the price.");
    if (d.id) await exec("UPDATE mlm_inventory_packs SET name = ?, description = ?, image = COALESCE(NULLIF(?, ''), image), price = ?, mrp = GREATEST(mrp, ?), is_active = ? WHERE id = ?", [d.name, d.tagline || null, d.image ?? "", d.price, d.price, active, d.id]);
    else await exec("INSERT INTO mlm_inventory_packs (slug, name, description, image, price, mrp, contents, is_active) VALUES (?, ?, ?, ?, ?, ?, '[]', ?)", [`${slug(d.name)}-${Date.now() % 10000}`, d.name, d.tagline || null, d.image || null, d.price, d.price, active]);
  } else return res(false, "Unknown catalog.");
  revalidatePath("/admin/mlm/catalog");
  revalidatePath("/network", "layout");
  return res(true, d.id ? "Saved." : "Added.");
}

export async function updateRequestAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("network", "edit");
  const v = z.object({ kind: z.enum(["service", "franchise"]), id: z.coerce.number().int().positive(), status: z.string().trim().max(20), note: z.string().trim().max(255).optional(), paid: z.string().optional() }).safeParse({
    kind: fd.get("kind"), id: fd.get("id"), status: fd.get("status"), note: fd.get("note") ?? undefined, paid: fd.get("paid") ?? undefined,
  });
  if (!v.success) return res(false, "Check the request.");
  const d = v.data;
  if (d.kind === "service") {
    if (!["requested", "quoted", "in_progress", "done", "cancelled"].includes(d.status)) return res(false, "Unknown status.");
    await exec("UPDATE mlm_service_requests SET status = ?, staff_note = ?, payment_status = IF(? = '1', 'paid', payment_status) WHERE id = ?", [d.status, d.note || null, d.paid ?? "", d.id]);
  } else {
    if (!["requested", "approved", "shipped", "active", "cancelled"].includes(d.status)) return res(false, "Unknown status.");
    await exec("UPDATE mlm_franchise_orders SET status = ?, staff_note = ?, payment_status = IF(? = '1', 'paid', payment_status) WHERE id = ?", [d.status, d.note || null, d.paid ?? "", d.id]);
  }
  revalidatePath("/admin/mlm/catalog");
  return res(true, "Updated — the member sees it on their page.");
}

const CouponIn = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,40}$/, "Code: 3–40 letters, numbers, - or _"),
  type: z.enum(["percent", "flat"]), value: z.coerce.number().positive().max(10_000_000),
  max_discount: z.string().optional(), min_order: z.coerce.number().min(0).default(0), valid_to: z.string().optional(),
  usage_limit: z.string().optional(), per_member_limit: z.coerce.number().int().min(1).max(100).default(1),
  applies: z.array(z.enum(["products", "services", "franchise"])).min(1, "Choose what it applies to"),
});

export async function createCouponAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("network", "edit");
  const v = CouponIn.safeParse({
    code: fd.get("code"), type: fd.get("type"), value: fd.get("value"), max_discount: fd.get("max_discount") ?? "", min_order: fd.get("min_order") || 0, valid_to: fd.get("valid_to") ?? "",
    usage_limit: fd.get("usage_limit") ?? "", per_member_limit: fd.get("per_member_limit") || 1, applies: fd.getAll("applies"),
  });
  if (!v.success) return res(false, v.error.issues[0]?.message ?? "Check the coupon.");
  const d = v.data;
  if (d.type === "percent" && d.value > 100) return res(false, "A percent coupon can't be more than 100%.");
  try {
    await exec(
      "INSERT INTO mlm_coupons (code, type, value, max_discount, min_order, valid_to, usage_limit, per_member_limit, applies_to, issued_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'admin')",
      [d.code, d.type, d.value, d.max_discount ? Number(d.max_discount) : null, d.min_order, d.valid_to || null, d.usage_limit ? Number(d.usage_limit) : null, d.per_member_limit, d.applies.join(",")],
    );
  } catch (e) {
    if ((e as { code?: string }).code === "ER_DUP_ENTRY") return res(false, "That code already exists.");
    throw e;
  }
  revalidatePath("/admin/mlm/coupons");
  return res(true, `Coupon ${d.code} created.`);
}

export async function toggleCouponAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("network", "edit");
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id) || id <= 0) return res(false, "Coupon not found.");
  await exec("UPDATE mlm_coupons SET is_active = 1 - is_active WHERE id = ?", [id]);
  revalidatePath("/admin/mlm/coupons");
  return res(true, "Coupon updated.");
}
