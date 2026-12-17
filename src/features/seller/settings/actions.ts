"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { saveUpload, UploadError } from "@/lib/storage";
import { getSeller } from "../identity";
import { checkPassword } from "@/lib/passwordPolicy";
import { createSession } from "@/lib/session";
import { revokeSessionsFor } from "@/lib/sessionRevoke";
import { fail, ok, type ActionResult } from "../result";

// Seller Hub settings. Legacy tables are only updated in columns that exist there:
//   vendor_list:   shop_name, shop_owner, contact, b_type, avatar, password
//   b_vendor_list: name, mobile, company_*, business_category, personal_message, website_url, profile_image, bank_*, upi_id, password
// Store rules (courier defaults, low-stock threshold, return window) live in seller_profiles.

const text = (max: number) => z.string().trim().max(max).optional().default("");
const s = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? String(fd.get(k)) : undefined);

export async function saveStoreRulesAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const p = z
    .object({
      store_tagline: text(200),
      default_courier_charge: z.coerce.number().min(0).max(100000),
      free_shipping_over: z.union([z.literal(""), z.coerce.number().min(0).max(10_000_000)]),
      default_eta_days: z.coerce.number().int().min(0).max(60),
      low_stock_threshold: z.coerce.number().int().min(0).max(100000),
      return_window_days: z.coerce.number().int().min(0).max(90),
    })
    .safeParse(Object.fromEntries(["store_tagline", "default_courier_charge", "free_shipping_over", "default_eta_days", "low_stock_threshold", "return_window_days"].map((k) => [k, s(fd, k) ?? ""])));
  if (!p.success) return fail("Use numbers for charges and days (₹0 or more).");
  const v = p.data;
  await exec(
    `INSERT INTO seller_profiles (seller_role, seller_id, store_tagline, default_courier_charge, free_shipping_over, default_eta_days, low_stock_threshold, return_window_days)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE store_tagline = VALUES(store_tagline), default_courier_charge = VALUES(default_courier_charge), free_shipping_over = VALUES(free_shipping_over),
       default_eta_days = VALUES(default_eta_days), low_stock_threshold = VALUES(low_stock_threshold), return_window_days = VALUES(return_window_days)`,
    [seller.role, seller.id, v.store_tagline || null, v.default_courier_charge, v.free_shipping_over === "" ? null : v.free_shipping_over, v.default_eta_days, v.low_stock_threshold, v.return_window_days],
  );
  revalidatePath("/seller", "layout");
  return ok("Store rules saved");
}

export async function saveProfileAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  let avatar: string | null = null;
  try {
    avatar = await saveUpload(fd.get("avatar") as File | null, `sellers/${seller.role}-${seller.id}`);
  } catch (e) {
    return fail(e instanceof UploadError ? e.message : "The photo couldn't be uploaded.");
  }
  if (seller.role === "vendor") {
    const p = z
      .object({ shop_name: z.string().trim().min(2, "Add your shop name.").max(200), shop_owner: z.string().trim().min(2, "Add the owner's name.").max(150), contact: text(20), b_type: text(150) })
      .safeParse({ shop_name: s(fd, "shop_name"), shop_owner: s(fd, "shop_owner"), contact: s(fd, "contact"), b_type: s(fd, "b_type") });
    if (!p.success) return fail(p.error.issues[0]?.message ?? "Check your details.");
    await exec(
      "UPDATE vendor_list SET shop_name = ?, shop_owner = ?, contact = ?, b_type = ?, avatar = COALESCE(?, avatar), date_updated = NOW() WHERE id = ?",
      [p.data.shop_name, p.data.shop_owner, p.data.contact, p.data.b_type || null, avatar, seller.id],
    );
  } else {
    const keys = ["name", "mobile", "company_name", "company_address", "company_city", "company_state", "company_pincode", "business_category", "personal_message", "website_url"] as const;
    const p = z
      .object({
        name: z.string().trim().min(2, "Add your name.").max(100),
        mobile: z.string().trim().regex(/^[0-9+\- ]{7,15}$/, "Enter a valid mobile number."),
        company_name: text(200),
        company_address: text(500),
        company_city: text(50),
        company_state: text(50),
        company_pincode: z.string().trim().regex(/^(\d{6})?$/, "Pincode has 6 digits.").optional().default(""),
        business_category: text(100),
        personal_message: text(1000),
        website_url: z.union([z.literal(""), z.string().trim().url("Website must start with https://").max(255)]).optional().default(""),
      })
      .safeParse(Object.fromEntries(keys.map((k) => [k, s(fd, k) ?? ""])));
    if (!p.success) return fail(p.error.issues[0]?.message ?? "Check your details.");
    const v = p.data;
    await exec(
      `UPDATE b_vendor_list SET name = ?, mobile = ?, company_name = ?, company_address = ?, company_city = ?, company_state = ?, company_pincode = ?,
         business_category = ?, personal_message = ?, website_url = ?, profile_image = COALESCE(?, profile_image) WHERE id = ?`,
      [v.name, v.mobile, v.company_name || null, v.company_address || null, v.company_city || null, v.company_state || null, v.company_pincode || null,
        v.business_category || null, v.personal_message || null, v.website_url || null, avatar, seller.id],
    );
  }
  revalidatePath("/seller", "layout");
  return ok("Profile saved");
}

export async function saveBankAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  if (seller.role !== "retailer") return fail("Bank details for B2B sellers are managed by Sky operations.");
  const p = z
    .object({
      bank_account_holder_name: text(100),
      bank_name: text(100),
      bank_account_number: z.string().trim().regex(/^(\d{6,20})?$/, "Account number is 6–20 digits.").optional().default(""),
      bank_ifsc_code: z.string().trim().toUpperCase().regex(/^([A-Z]{4}0[A-Z0-9]{6})?$/, "IFSC looks like HDFC0001234.").optional().default(""),
      bank_branch: text(100),
      upi_id: z.string().trim().regex(/^([\w.\-]{2,}@[a-zA-Z]{2,})?$/, "UPI ID looks like name@bank.").optional().default(""),
    })
    .safeParse(Object.fromEntries(["bank_account_holder_name", "bank_name", "bank_account_number", "bank_ifsc_code", "bank_branch", "upi_id"].map((k) => [k, s(fd, k) ?? ""])));
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Check your bank details.");
  const v = p.data;
  await exec(
    "UPDATE b_vendor_list SET bank_account_holder_name = ?, bank_name = ?, bank_account_number = ?, bank_ifsc_code = ?, bank_branch = ?, upi_id = ? WHERE id = ?",
    [v.bank_account_holder_name || null, v.bank_name || null, v.bank_account_number || null, v.bank_ifsc_code || null, v.bank_branch || null, v.upi_id || null, seller.id],
  );
  revalidatePath("/seller/settings");
  return ok("Payout details saved");
}

export async function changePasswordAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const current = s(fd, "current") ?? "";
  const next = s(fd, "next") ?? "";
  if (next !== (s(fd, "confirm") ?? "")) return fail("The two new passwords don't match.");
  const table = seller.role === "vendor" ? "vendor_list" : "b_vendor_list";
  const row = await one<{ password: string }>(`SELECT password FROM ${table} WHERE id = ?`, [seller.id]);
  if (!(await verifyPassword(current, row?.password)).ok) return fail("Your current password isn't right.");
  const bad = await checkPassword(next, { email: seller.email, name: seller.name });
  if (bad) return fail(bad);
  await exec(`UPDATE ${table} SET password = ? WHERE id = ?`, [await hashPassword(next), seller.id]);
  await revokeSessionsFor(seller.role, seller.id, { reason: "Password changed", keepNewest: true });
  await createSession({ uid: seller.id, role: seller.role, name: seller.name, email: seller.email });
  return ok("Password changed. Other devices were signed out.");
}
