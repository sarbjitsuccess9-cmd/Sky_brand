import "server-only";
import { z } from "zod";
import { exec, one, query } from "@/lib/db";
import type { BillingCycle, ProductBilling } from "./billing-label";

// Server side of BillingCycleFields: read + save. Product editors call saveProductBilling() after they save the product.

/** Billing for many products at once (for cards/lists). Products without a row are one-time and are left out. */
export async function getBillingFor(productIds: number[]): Promise<Record<number, ProductBilling>> {
  const ids = [...new Set(productIds.filter((n) => Number.isInteger(n) && n > 0))];
  if (!ids.length) return {};
  const rows = await query<{ product_id: number; cycle: BillingCycle; price: string | null; trial_days: number }>(
    `SELECT product_id, cycle, price, trial_days FROM sky_product_billing WHERE cycle <> 'one_time' AND product_id IN (${ids.map(() => "?").join(",")})`,
    ids,
  );
  return Object.fromEntries(rows.map((r) => [r.product_id, { cycle: r.cycle, price: r.price == null ? null : Number(r.price), trialDays: r.trial_days }]));
}

export async function getProductBilling(productId: number): Promise<ProductBilling> {
  return (await getBillingFor([productId]))[productId] ?? { cycle: "one_time", price: null, trialDays: 0 };
}

const schema = z.object({
  cycle: z.enum(["one_time", "monthly", "quarterly", "yearly"]),
  price: z.coerce.number().min(0).max(10_000_000).optional(),
  trial: z.coerce.number().int().min(0).max(365).optional(),
});

/**
 * Save the BillingCycleFields values for a product the caller has already proven is theirs
 * (this re-checks ownership through product_list.eb_vendor_id = ownerId). Returns an error string or null.
 */
export async function saveProductBilling(ownerId: number, productId: number, fd: FormData): Promise<string | null> {
  const parsed = schema.safeParse({
    cycle: fd.get("billing_cycle") || "one_time",
    price: String(fd.get("billing_price") ?? "").replace(/[^0-9.]/g, "") || undefined,
    trial: fd.get("billing_trial_days") || 0,
  });
  if (!parsed.success) return "Check the billing details.";
  const mine = await one("SELECT id FROM product_list WHERE id = ? AND eb_vendor_id = ?", [productId, ownerId]);
  if (!mine) return "Product not found.";
  const d = parsed.data;
  if (d.cycle === "one_time") {
    await exec("DELETE FROM sky_product_billing WHERE product_id = ?", [productId]);
    return null;
  }
  await exec(
    "INSERT INTO sky_product_billing (product_id, cycle, price, trial_days) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE cycle = VALUES(cycle), price = VALUES(price), trial_days = VALUES(trial_days)",
    [productId, d.cycle, d.price ?? null, d.trial ?? 0],
  );
  return null;
}
