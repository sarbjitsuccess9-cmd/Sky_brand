"use server";

import { revalidatePath } from "next/cache";
import { exec, one, transaction } from "@/lib/db";
import { requirePermission } from "./access";
import { audit } from "./audit";
import type { Action } from "./modules";
import { saveUpload, UploadError } from "@/lib/storage";
import { slugify, toNumber } from "@/lib/format";
import { field } from "@/lib/utils";
import { NEXT_STATUS, statusLabel } from "@/features/orders/status";
import { legacyPlanEnum } from "@/features/home/plans";
import { notifyDocumentStatus, notifyOrderStatus, notifyTeamMessage } from "@/features/notifications/events";
import {
  BANNER_ZONES,
  DOC_STATUSES,
  LEAD_STATUSES,
  MEETING_STATUSES,
  PLANS,
  TUTORIAL_LEVELS,
  type ActionResult,
} from "./types";
import { emitEvent } from "@/features/automation/emit"; // AU
import { publicChanged, revalidateProduct, type PublicArea } from "@/lib/publicCache";
import { mirrorRegistration } from "@/features/docmgmt/core"; // LD

// Every action: requirePermission(module, action) first (src/features/admin/access.ts), validate, write, revalidate the panel, return a toast message.

const guard = (module: string, action: Action = "edit") => requirePermission(module, action);
const ok = (message: string): ActionResult => {
  revalidatePath("/admin", "layout");
  return { ok: true, message, ts: Date.now() };
};
// Public pages are cached (ISR): tell them what changed so the edit shows up at once (src/lib/publicCache.ts).
const okPub = (area: PublicArea, message: string): ActionResult => {
  publicChanged(area);
  return ok(message);
};
const okProduct = async (id: number, message: string): Promise<ActionResult> => {
  await revalidateProduct(id);
  return ok(message);
};
const fail = (message: string): ActionResult => ({ ok: false, message, ts: Date.now() });
const int = (fd: FormData, name: string) => {
  const n = Number.parseInt(field(fd, name), 10);
  return Number.isFinite(n) ? n : 0;
};
const oneOf = <T extends readonly string[]>(list: T, v: string): v is T[number] => (list as readonly string[]).includes(v);

async function upload(fd: FormData, name: string, folder: string): Promise<{ path: string | null; error?: string }> {
  try {
    return { path: await saveUpload(fd.get(name) as File | null, folder) };
  } catch (e) {
    if (e instanceof UploadError) return { path: null, error: e.message };
    throw e;
  }
}

// eb_messages.staff_id = operations_advisors.id of the advisor speaking (NULL = "Sky team"),
// so team messages are signed by the entrepreneur's own advisor.
async function primaryAdvisorId(userId: number): Promise<number | null> {
  const r = await one<{ advisor_id: number }>(
    "SELECT advisor_id FROM user_advisors WHERE user_id = ? ORDER BY is_primary DESC, id LIMIT 1",
    [userId],
  );
  return r?.advisor_id ?? null;
}

async function notifyEntrepreneur(userId: number, _staffUserId: number, body: string, bell = true) {
  await exec("INSERT INTO eb_messages (user_id, sender, staff_id, body) VALUES (?, 'team', ?, ?)", [userId, await primaryAdvisorId(userId), body]);
  if (bell) await notifyTeamMessage(userId, body); // NT: the same line lands in the Engine bell / push
}

/* ── Entrepreneurs ────────────────────────────────────────────────────────────────── */
export async function setEntrepreneurFlag(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard("entrepreneurs", "edit");
  const id = int(fd, "id");
  const flag = field(fd, "flag");
  const value = field(fd, "value") === "1" ? 1 : 0;
  if (!["is_verified", "is_active", "is_featured"].includes(flag)) return fail("Unknown setting.");
  const extra = flag === "is_verified" ? ", verification_date = IF(? = 1, NOW(), verification_date)" : "";
  const params = flag === "is_verified" ? [value, value, id] : [value, id];
  const r = await exec(`UPDATE eb_vendor_list SET ${flag} = ?${extra} WHERE id = ?`, params);
  if (!r.affectedRows) return fail("Entrepreneur not found.");
  const label = { is_verified: value ? "Verified" : "Verification removed", is_active: value ? "Account activated" : "Account deactivated", is_featured: value ? "Featured on Sky" : "Removed from featured" }[flag];
  await audit({ action: "entrepreneur.flag", module: "entrepreneurs", targetType: "entrepreneur", targetId: id, detail: `${label} (${flag})`, after: { [flag]: value } });
  return ok(label!);
}

export async function changeEntrepreneurPlan(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await guard("entrepreneurs", "edit");
  const id = int(fd, "id");
  const plan = field(fd, "plan");
  const endDate = field(fd, "end_date");
  const kind = field(fd, "kind"); // trial | paid
  if (!oneOf(PLANS, plan)) return fail("Choose a valid plan.");
  if (endDate && !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return fail("End date must be a date.");
  const prevPlan = await one<{ sky_plan: string | null; subscription_end_date: string | null }>("SELECT sky_plan, subscription_end_date FROM eb_vendor_list WHERE id = ?", [id]);
  const subId = kind === "trial" ? `TRIAL-EBUS${id}` : `ADMIN-EBUS${id}`;
  const r = await exec(
    `UPDATE eb_vendor_list SET subscription_plan = ?, sky_plan = ?, subscription_id = ?,
       subscription_start_date = COALESCE(subscription_start_date, CURDATE()),
       subscription_end_date = COALESCE(?, subscription_end_date) WHERE id = ?`,
    [legacyPlanEnum(plan), plan, subId, endDate || null, id],
  );
  if (!r.affectedRows) return fail("Entrepreneur not found.");
  await notifyEntrepreneur(id, s.uid, `Your plan is now ${plan[0]!.toUpperCase()}${plan.slice(1)}${kind === "trial" ? " (free trial)" : ""}${endDate ? ` until ${endDate}` : ""}.`);
  await audit({ action: "plan.change", module: "entrepreneurs", targetType: "entrepreneur", targetId: id, detail: `${prevPlan?.sky_plan ?? "none"} → ${plan}${kind === "trial" ? " (trial)" : ""}${endDate ? ` until ${endDate}` : ""}`, before: prevPlan, after: { sky_plan: plan, kind, end_date: endDate || null } });
  return ok(`Plan changed to ${plan}.`);
}

export async function extendTrial(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await guard("entrepreneurs", "edit");
  const id = int(fd, "id");
  const months = int(fd, "months");
  if (months < 1 || months > 24) return fail("Extend by 1 to 24 months.");
  const r = await exec(
    `UPDATE eb_vendor_list
     SET subscription_end_date = GREATEST(COALESCE(subscription_end_date, CURDATE()), CURDATE()) + INTERVAL ? MONTH
     WHERE id = ?`,
    [months, id],
  );
  if (!r.affectedRows) return fail("Entrepreneur not found.");
  const e = await one<{ subscription_end_date: string }>("SELECT subscription_end_date FROM eb_vendor_list WHERE id = ?", [id]);
  await notifyEntrepreneur(id, s.uid, `Good news — we've extended your plan by ${months} month${months > 1 ? "s" : ""}. It now runs until ${e?.subscription_end_date}.`);
  await audit({ action: "plan.extend_trial", module: "entrepreneurs", targetType: "entrepreneur", targetId: id, detail: `Extended by ${months} month(s) → ${e?.subscription_end_date}` });
  return ok(`Extended by ${months} month${months > 1 ? "s" : ""} — now ends ${e?.subscription_end_date}.`);
}

/* ── Documents ────────────────────────────────────────────────────────────────────── */
export async function updateRegistration(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await guard("documents", "edit");
  const id = int(fd, "id");
  const status = field(fd, "status");
  const number = field(fd, "registration_number");
  const notes = field(fd, "notes");
  if (!oneOf(DOC_STATUSES, status)) return fail("Choose a valid status.");
  if (status === "rejected" && !notes) return fail("Add a note so the entrepreneur knows what to fix.");
  const doc = await one<{ user_id: number; type_name: string }>(
    "SELECT r.user_id, t.name AS type_name FROM user_registrations r JOIN registration_types t ON t.id = r.registration_type_id WHERE r.id = ?",
    [id],
  );
  if (!doc) return fail("Document not found.");
  await exec(
    `UPDATE user_registrations SET status = ?, registration_number = COALESCE(NULLIF(?, ''), registration_number), notes = ?,
       approved_at = CASE WHEN ? IN ('approved', 'completed') THEN COALESCE(approved_at, NOW()) ELSE NULL END
     WHERE id = ?`,
    [status, number, notes || null, status, id],
  );
  const verb = { pending: "is back in review", approved: "is approved", completed: "is complete", rejected: "needs changes" }[status];
  await notifyEntrepreneur(
    doc.user_id,
    s.uid,
    `Your ${doc.type_name} ${verb}.${number ? ` Registration number: ${number}.` : ""}${notes ? ` ${notes}` : ""}`,
    false,
  );
  await notifyDocumentStatus(doc.user_id, doc.type_name, verb ?? "was updated", `${number ? `Registration number: ${number}. ` : ""}${notes}`.trim());
  await mirrorRegistration(id, { kind: "staff", id: s.uid }); // LD: keep the documentation case in step
  await audit({ action: "document.review", module: "documents", targetType: "registration", targetId: id, detail: `${doc.type_name} marked ${status}${number ? ` (no. ${number})` : ""}`, after: { status } });
  return ok(`${doc.type_name} marked ${status}. The entrepreneur has been notified.`);
}

/* ── Products ─────────────────────────────────────────────────────────────────────── */
export async function toggleProductFlag(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard("products", "edit");
  const id = int(fd, "id");
  const flag = field(fd, "flag");
  if (!["status", "is_featured", "is_trending", "is_spotlight"].includes(flag)) return fail("Unknown setting.");
  const r = await exec(`UPDATE product_list SET ${flag} = 1 - ${flag}, date_updated = NOW() WHERE id = ?`, [id]);
  if (!r.affectedRows) return fail("Product not found.");
  const p = await one<Record<string, number>>(`SELECT ${flag} AS v FROM product_list WHERE id = ?`, [id]);
  const on = p?.v === 1;
  const label = { status: on ? "Product is live" : "Product hidden", is_featured: on ? "Marked featured" : "Removed from featured", is_trending: on ? "Marked trending" : "Removed from trending", is_spotlight: on ? "Added to spotlight" : "Removed from spotlight" }[flag];
  await audit({ action: "product.flag", module: "products", targetType: "product", targetId: id, detail: `${label} (${flag})`, after: { [flag]: on ? 1 : 0 } });
  return okProduct(id, label!);
}

export async function updateProductQuick(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard("products", "edit");
  const id = int(fd, "id");
  const price = toNumber(field(fd, "price"));
  const reg = toNumber(field(fd, "reg_price")) || price;
  const stock = int(fd, "stock");
  if (price <= 0) return fail("Price must be more than ₹0.");
  if (reg < price) return fail("MRP can't be lower than the selling price.");
  if (stock < 0) return fail("Stock can't be negative.");
  const before = await one<{ price: string; reg_price: string; stock: string }>("SELECT price, reg_price, stock FROM product_list WHERE id = ?", [id]);
  const r = await exec("UPDATE product_list SET price = ?, reg_price = ?, stock = ?, date_updated = NOW() WHERE id = ?", [String(price), String(reg), String(stock), id]);
  if (!r.affectedRows) return fail("Product not found.");
  await audit({ action: "product.update", module: "products", targetType: "product", targetId: id, detail: `Price ₹${price}, MRP ₹${reg}, stock ${stock}`, before, after: { price, reg_price: reg, stock } });
  return okProduct(id, "Price and stock saved.");
}

export async function deleteProduct(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard("products", "delete");
  const id = int(fd, "id");
  const r = await exec("UPDATE product_list SET delete_flag = 1, status = 0, date_updated = NOW() WHERE id = ?", [id]);
  if (!r.affectedRows) return fail("Product not found.");
  await audit({ action: "product.delete", module: "products", targetType: "product", targetId: id, detail: "Removed from the catalogue (soft delete)" });
  return okProduct(id, "Product removed from the catalogue.");
}

export async function createHouseProduct(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard("products", "edit");
  const name = field(fd, "name");
  const category = int(fd, "category_id");
  const price = toNumber(field(fd, "price"));
  const reg = toNumber(field(fd, "reg_price")) || price;
  const stock = int(fd, "stock");
  const headline = field(fd, "headline");
  const description = field(fd, "description");
  if (name.length < 3) return fail("Give the product a name (3+ characters).");
  if (!category) return fail("Choose a category.");
  if (price <= 0) return fail("Price must be more than ₹0.");
  if (reg < price) return fail("MRP can't be lower than the selling price.");
  const img = await upload(fd, "image", "products");
  if (img.error) return fail(img.error);
  const imagePath = img.path || field(fd, "image_url");
  if (!imagePath) return fail("Upload a product photo or paste an image path.");

  const id = await transaction(async (conn) => {
    const { insertId } = await exec(
      `INSERT INTO product_list (vendor_id, eb_vendor_id, category_id, name, headline, sku, pack_name, pack_info, description, tags, key_text,
         reg_price, price, stock, warranty, delivery_free, image_path, status, is_featured, is_trending, tax, date_created)
       VALUES (NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        category,
        name,
        headline || null,
        field(fd, "sku") || "0",
        field(fd, "pack_name") || "Unit",
        field(fd, "pack_info") || "",
        description || headline || name,
        field(fd, "tags") || slugify(name).replace(/-/g, ","),
        headline || null,
        String(reg),
        String(price),
        String(Math.max(0, stock)),
        field(fd, "warranty") || "0",
        price >= 999 ? 1 : 0,
        imagePath,
        field(fd, "status") === "0" ? 0 : 1,
        fd.get("is_featured") ? 1 : 0,
        fd.get("is_trending") ? 1 : 0,
        field(fd, "tax") || "18",
      ],
      conn,
    );
    if (!field(fd, "sku")) await exec("UPDATE product_list SET sku = ? WHERE id = ?", [`SKY-${String(insertId).padStart(4, "0")}`, insertId], conn);
    await exec("INSERT INTO product_image (product_id, image_url, image_order) VALUES (?, ?, 1)", [String(insertId), imagePath], conn);
    return insertId;
  });
  await audit({ action: "product.create", module: "products", targetType: "product", targetId: id, detail: `House product “${name}” at ₹${price}`, after: { name, price, reg_price: reg, stock, category } });
  return ok(`“${name}” is live (#${id}).`);
}

/* ── Orders ───────────────────────────────────────────────────────────────────────── */
export async function updateOrderStatus(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await guard("orders", "edit");
  const id = int(fd, "id");
  const raw = field(fd, "status");
  const tracking = field(fd, "tracking_id");
  const notes = field(fd, "notes");
  const order = await one<{ status: number; payment_method: string | null; tracking_id: string | null }>("SELECT status, payment_method, tracking_id FROM order_list WHERE id = ?", [id]);
  if (!order) return fail("Order not found.");
  const status = raw === "" ? order.status : Number(raw);
  if (status !== order.status && !(NEXT_STATUS[order.status] ?? []).includes(status)) {
    return fail(`An order that is ${statusLabel(order.status).toLowerCase()} can't move to ${statusLabel(status).toLowerCase()}.`);
  }
  if (status === order.status && tracking === (order.tracking_id ?? "") && !notes) return fail("Nothing changed.");
  await transaction(async (conn) => {
    await exec(
      `UPDATE order_list SET status = ?, tracking_id = NULLIF(?, ''),
         payment_status = CASE WHEN ? = 4 AND payment_method = 'cod' THEN 'paid' WHEN ? = 5 AND payment_status = 'paid' THEN 'refund_pending' ELSE payment_status END,
         date_updated = NOW() WHERE id = ?`,
      [status, tracking, status, status, id],
      conn,
    );
    // order_status_log.status holds the numeric code as a string ("3") — the shared StatusTimeline reads it that way.
    await exec("INSERT INTO order_status_log (order_id, status, notes, created_by) VALUES (?, ?, ?, ?)", [id, String(status), notes || null, s.uid], conn);
    if (tracking && tracking !== order.tracking_id) {
      await exec("INSERT INTO order_tracking (order_id, tracking_id, status, notes) VALUES (?, ?, ?, ?)", [id, tracking, statusLabel(status).toLowerCase(), notes || null], conn);
    }
  });
  if (status !== order.status) {
    await notifyOrderStatus(id, status);
    const who = await one<{ client_id: number | null; code: string }>("SELECT client_id, code FROM order_list WHERE id = ?", [id]);
    await emitEvent("order.status", { orderId: id, code: who?.code, status, statusLabel: statusLabel(status), ...(who?.client_id ? { userRole: "customer", userId: who.client_id } : {}) }, { role: "admin", id: s.uid }); // AU
  }
  await audit({ action: "order.status", module: "orders", targetType: "order", targetId: id, detail: `${statusLabel(order.status)} → ${statusLabel(status)}${tracking ? ` · tracking ${tracking}` : ""}`, before: { status: order.status, tracking_id: order.tracking_id }, after: { status, tracking_id: tracking || null } });
  return ok(status !== order.status ? `Order marked ${statusLabel(status).toLowerCase()}.` : "Order updated.");
}

/* ── Banners ──────────────────────────────────────────────────────────────────────── */
export async function saveBanner(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard("products", "edit");
  const id = int(fd, "id");
  const zone = field(fd, "zone");
  const title = field(fd, "title");
  if (!oneOf(BANNER_ZONES, zone)) return fail("Choose where the banner shows.");
  if (!title) return fail("Banners need a title.");
  const img = await upload(fd, "image", "banners");
  if (img.error) return fail(img.error);
  const imagePath = img.path || field(fd, "image_path");
  if (!imagePath) return fail("Upload a banner image.");
  const price = field(fd, "price") ? toNumber(field(fd, "price")) : null;
  const oldPrice = field(fd, "old_price") ? toNumber(field(fd, "old_price")) : null;
  const values = [zone, imagePath, field(fd, "eyebrow") || null, title, field(fd, "subtitle") || null, price, oldPrice, field(fd, "link") || "#", int(fd, "sort_order"), field(fd, "status") === "0" ? 0 : 1];
  if (id) {
    const r = await exec(
      "UPDATE banners SET zone = ?, image_path = ?, eyebrow = ?, title = ?, subtitle = ?, price = ?, old_price = ?, link = ?, sort_order = ?, status = ? WHERE id = ?",
      [...values, id],
    );
    return r.affectedRows ? okPub("home", "Banner saved.") : fail("Banner not found.");
  }
  await exec("INSERT INTO banners (zone, image_path, eyebrow, title, subtitle, price, old_price, link, sort_order, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", values);
  await audit({ action: "banner.create", module: "products", targetType: "banner", detail: `${zone}: ${title}` });
  return okPub("home", "Banner added.");
}

export async function deleteBanner(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard("products", "delete");
  const r = await exec("DELETE FROM banners WHERE id = ?", [int(fd, "id")]);
  if (!r.affectedRows) return fail("Banner not found.");
  await audit({ action: "banner.delete", module: "products", targetType: "banner", targetId: int(fd, "id"), detail: "Banner deleted" });
  return okPub("home", "Banner deleted.");
}

/* ── Categories ───────────────────────────────────────────────────────────────────── */
export async function saveCategory(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard("products", "edit");
  const id = int(fd, "id");
  const name = field(fd, "name");
  if (name.length < 2) return fail("Give the category a name.");
  const img = await upload(fd, "image", "categories");
  if (img.error) return fail(img.error);
  const image = img.path || field(fd, "image_path") || null;
  const vals = [name, field(fd, "description"), image, field(fd, "status") === "0" ? 0 : 1, int(fd, "sort_order")];
  if (id) {
    const r = await exec(
      "UPDATE category_list SET name = ?, description = ?, image = ?, status = ?, sort_order = ?, date_updated = NOW() WHERE id = ? AND eb_vendor_id IS NULL",
      [...vals, id],
    );
    return r.affectedRows ? okPub("site", "Category saved.") : fail("Category not found.");
  }
  await exec("INSERT INTO category_list (vendor_id, eb_vendor_id, name, description, image, status, sort_order, delete_flag) VALUES (0, NULL, ?, ?, ?, ?, ?, 0)", vals);
  return okPub("site", `Category “${name}” added.`);
}

export async function deleteCategory(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard("products", "delete");
  const id = int(fd, "id");
  const used = await one<{ n: number }>("SELECT COUNT(*) AS n FROM product_list WHERE category_id = ? AND delete_flag = 0", [id]);
  if (Number(used?.n) > 0) return fail(`Move its ${used?.n} products to another category first.`);
  const r = await exec("UPDATE category_list SET delete_flag = 1, status = 0 WHERE id = ? AND eb_vendor_id IS NULL", [id]);
  if (!r.affectedRows) return fail("Category not found.");
  await audit({ action: "category.delete", module: "products", targetType: "category", targetId: id, detail: "Category removed" });
  return okPub("site", "Category removed.");
}

/* ── Business types ───────────────────────────────────────────────────────────────── */
export async function toggleModuleFlag(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard("settings", "edit");
  const id = int(fd, "id");
  const flag = field(fd, "flag");
  if (!["is_active", "is_featured"].includes(flag)) return fail("Unknown setting.");
  const r = await exec(`UPDATE business_modules SET ${flag} = 1 - ${flag} WHERE id = ?`, [id]);
  return r.affectedRows ? okPub("business", flag === "is_active" ? "Visibility updated." : "Featured updated.") : fail("Business type not found.");
}

export async function updateModule(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard("settings", "edit");
  const id = int(fd, "id");
  const name = field(fd, "name");
  if (name.length < 2) return fail("Give the business type a name.");
  const r = await exec("UPDATE business_modules SET name = ?, description = ?, category = ?, tags = ? WHERE id = ?", [
    name,
    field(fd, "description") || null,
    field(fd, "category") || null,
    field(fd, "tags") || null,
    id,
  ]);
  return r.affectedRows ? okPub("business", "Business type saved.") : fail("Business type not found.");
}

/* ── Plans & trial ────────────────────────────────────────────────────────────────── */
export async function savePlan(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard("plans", "edit");
  const id = int(fd, "id");
  const name = field(fd, "plan_name");
  const price = toNumber(field(fd, "plan_price"));
  const months = int(fd, "plan_duration_months");
  const features = field(fd, "plan_features")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!name) return fail("Plans need a name.");
  if (price < 0) return fail("Price can't be negative.");
  if (months < 1) return fail("Billing period must be at least 1 month.");
  const freeMonths = int(fd, "free_months");
  if (freeMonths < 0 || freeMonths > 24) return fail("Free months must be between 0 and 24.");
  const plan = await one<{ plan_id: string }>("SELECT plan_id FROM subscription_plans WHERE id = ?", [id]);
  if (!plan) return fail("Plan not found.");
  await transaction(async (conn) => {
    await exec(
      "UPDATE subscription_plans SET plan_name = ?, plan_price = ?, plan_duration_months = ?, plan_features = ?, is_active = ? WHERE id = ?",
      [name, price, months, JSON.stringify(features), fd.get("is_active") ? 1 : 0, id],
      conn,
    );
    if (fd.get("on_site")) {
      await exec(
        `INSERT INTO sky_plan_details (plan_id, tagline, free_months, badge, is_featured, contact_only, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE tagline = VALUES(tagline), free_months = VALUES(free_months), badge = VALUES(badge),
           is_featured = VALUES(is_featured), contact_only = VALUES(contact_only), sort_order = VALUES(sort_order)`,
        [
          plan.plan_id,
          field(fd, "tagline") || null,
          freeMonths,
          field(fd, "badge") || null,
          fd.get("is_featured") ? 1 : 0,
          fd.get("contact_only") ? 1 : 0,
          int(fd, "sort_order"),
        ],
        conn,
      );
    } else {
      await exec("DELETE FROM sky_plan_details WHERE plan_id = ?", [plan.plan_id], conn);
    }
  });
  revalidatePath("/you");
  revalidatePath("/engine/billing");
  await audit({ action: "plan.save", module: "plans", targetType: "plan", targetId: plan.plan_id, detail: `${name}: ₹${price} per ${months} month(s)${fd.get("is_active") ? "" : " (inactive)"}`, after: { name, price, months, features: features.length, active: Boolean(fd.get("is_active")) } });
  return okPub("content", `${name} plan saved.`);
}

async function upsertSetting(key: string, value: string) {
  await exec("INSERT INTO settings (`key`, `value`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`), date_updated = NOW()", [key, value]);
}

export async function saveTrialSettings(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard("plans", "edit");
  const months = int(fd, "free_trial_months");
  const plan = field(fd, "trial_plan");
  if (months < 0 || months > 24) return fail("Free trial must be between 0 and 24 months.");
  if (!oneOf(PLANS, plan)) return fail("Choose the plan new entrepreneurs get.");
  await upsertSetting("free_trial_months", String(months));
  await upsertSetting("trial_plan", plan);
  await audit({ action: "plan.trial_settings", module: "plans", targetType: "setting", targetId: "free_trial_months", detail: `${months} month(s) of ${plan}`, after: { months, plan } });
  return ok(`New entrepreneurs now get ${months} month${months === 1 ? "" : "s"} of ${plan} free.`);
}

/* ── Meetings ─────────────────────────────────────────────────────────────────────── */
export async function updateMeeting(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await guard("entrepreneurs", "edit");
  const id = int(fd, "id");
  const status = field(fd, "status");
  const advisor = int(fd, "advisor_id") || null;
  const when = field(fd, "scheduled_at");
  if (!oneOf(MEETING_STATUSES, status)) return fail("Choose a valid status.");
  const m = await one<{ user_id: number; topic: string; status: string }>("SELECT user_id, topic, status FROM eb_meetings WHERE id = ?", [id]);
  if (!m) return fail("Meeting not found.");
  const dt = when ? when.replace("T", " ") + (when.length === 16 ? ":00" : "") : null;
  await exec("UPDATE eb_meetings SET status = ?, advisor_id = ?, scheduled_at = COALESCE(?, scheduled_at) WHERE id = ?", [status, advisor, dt, id]);
  if (status !== m.status && (status === "confirmed" || status === "cancelled")) {
    const a = advisor ? await one<{ name: string }>("SELECT name FROM operations_advisors WHERE id = ?", [advisor]) : null;
    await notifyEntrepreneur(
      m.user_id,
      s.uid,
      status === "confirmed"
        ? `Your session “${m.topic}” is confirmed${a ? ` with ${a.name}` : ""}${dt ? ` for ${dt.slice(0, 16)}` : ""}.`
        : `Your session “${m.topic}” was cancelled. Reply here and we'll find a new time.`,
    );
  }
  await audit({ action: "meeting.update", module: "entrepreneurs", targetType: "meeting", targetId: id, detail: `${m.status} → ${status}`, after: { status, advisor, scheduled_at: dt } });
  return ok("Meeting updated.");
}

/* ── Messages ─────────────────────────────────────────────────────────────────────── */
export async function replyMessage(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await guard("messages", "edit");
  const userId = int(fd, "user_id");
  const body = field(fd, "body");
  if (!body) return fail("Write a reply first.");
  if (body.length > 4000) return fail("Keep replies under 4,000 characters.");
  const e = await one<{ id: number }>("SELECT id FROM eb_vendor_list WHERE id = ?", [userId]);
  if (!e) return fail("Entrepreneur not found.");
  await notifyEntrepreneur(userId, s.uid, body);
  await exec("UPDATE eb_messages SET read_at = NOW() WHERE user_id = ? AND sender = 'user' AND read_at IS NULL", [userId]);
  return ok("Reply sent.");
}

/* ── Leads ────────────────────────────────────────────────────────────────────────── */
export async function updateLeadStatus(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard("leads", "edit");
  const status = field(fd, "status");
  if (!oneOf(LEAD_STATUSES, status)) return fail("Choose a valid status.");
  const r = await exec("UPDATE partner_leads SET status = ? WHERE id = ?", [status, int(fd, "id")]);
  if (!r.affectedRows) return fail("Lead not found.");
  await audit({ action: "lead.status", module: "leads", targetType: "lead", targetId: int(fd, "id"), detail: `Marked ${status}` });
  return ok(`Lead marked ${status}.`);
}

/* ── Tutorials ────────────────────────────────────────────────────────────────────── */
export async function saveTutorial(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard("tutorials", "edit");
  const id = int(fd, "id");
  const title = field(fd, "title");
  const slug = slugify(field(fd, "slug") || title);
  const level = field(fd, "level") || "beginner";
  if (title.length < 3) return fail("Give the tutorial a title.");
  if (!slug) return fail("Add a URL slug.");
  if (!oneOf(TUTORIAL_LEVELS, level)) return fail("Choose a level.");
  const clash = await one<{ id: number }>("SELECT id FROM tutorials WHERE slug = ? AND id <> ?", [slug, id]);
  if (clash) return fail(`Another tutorial already uses /learn/${slug}.`);
  const img = await upload(fd, "thumbnail_file", "tutorials");
  if (img.error) return fail(img.error);
  const vals = [
    slug,
    title,
    field(fd, "summary") || null,
    field(fd, "category") || "Getting started",
    level,
    Math.max(1, int(fd, "duration_min")),
    field(fd, "video_url") || null,
    img.path || field(fd, "thumbnail") || null,
    field(fd, "body") || null,
    int(fd, "sort_order"),
    field(fd, "status") === "0" ? 0 : 1,
  ];
  if (id) {
    const r = await exec(
      "UPDATE tutorials SET slug = ?, title = ?, summary = ?, category = ?, level = ?, duration_min = ?, video_url = ?, thumbnail = ?, body = ?, sort_order = ?, status = ? WHERE id = ?",
      [...vals, id],
    );
    return r.affectedRows ? ok("Tutorial saved.") : fail("Tutorial not found.");
  }
  await exec("INSERT INTO tutorials (slug, title, summary, category, level, duration_min, video_url, thumbnail, body, sort_order, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", vals);
  return ok(`Tutorial “${title}” published.`);
}

export async function deleteTutorial(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard("tutorials", "delete");
  const r = await exec("DELETE FROM tutorials WHERE id = ?", [int(fd, "id")]);
  if (!r.affectedRows) return fail("Tutorial not found.");
  await audit({ action: "tutorial.delete", module: "tutorials", targetType: "tutorial", targetId: int(fd, "id"), detail: "Tutorial deleted" });
  return ok("Tutorial deleted.");
}

/* ── Settings & newsletter ────────────────────────────────────────────────────────── */
export async function saveSetting(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard("settings", "edit");
  const key = field(fd, "key").toLowerCase();
  if (!/^[a-z0-9_.-]{2,100}$/.test(key)) return fail("Keys use lowercase letters, numbers and underscores.");
  const value = typeof fd.get("value") === "string" ? String(fd.get("value")) : "";
  const prev = await one<{ value: string | null }>("SELECT `value` FROM settings WHERE `key` = ?", [key]);
  await upsertSetting(key, value);
  // Settings can hold keys and secrets: record that the key changed, never the value.
  await audit({ action: "setting.save", module: "settings", targetType: "setting", targetId: key, detail: `${prev ? "Changed" : "Added"} setting ${key}` });
  return ok(`Saved ${key}.`);
}

export async function deleteSetting(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard("settings", "delete");
  const key = field(fd, "key");
  if (["site_name", "free_trial_months", "trial_plan"].includes(key)) return fail(`${key} is required by the app and can't be deleted.`);
  const r = await exec("DELETE FROM settings WHERE `key` = ?", [key]);
  if (!r.affectedRows) return fail("Setting not found.");
  await audit({ action: "setting.delete", module: "settings", targetType: "setting", targetId: key, detail: `Deleted setting ${key}` });
  return ok(`Deleted ${key}.`);
}

export async function setSubscriberStatus(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard("messages", "edit");
  const r = await exec("UPDATE newsletter_subscribers SET status = ? WHERE id = ?", [field(fd, "status") === "1" ? 1 : 0, int(fd, "id")]);
  return r.affectedRows ? ok(field(fd, "status") === "1" ? "Resubscribed." : "Unsubscribed.") : fail("Subscriber not found.");
}
