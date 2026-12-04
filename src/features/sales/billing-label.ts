// Client-safe helpers for subscription-style products (sky_product_billing).
import { formatINR } from "@/lib/format";

export type BillingCycle = "one_time" | "monthly" | "quarterly" | "yearly";
export const BILLING_CYCLES: { value: BillingCycle; label: string; per: string }[] = [
  { value: "one_time", label: "One-time purchase", per: "" },
  { value: "monthly", label: "Monthly subscription", per: "month" },
  { value: "quarterly", label: "Every 3 months", per: "quarter" },
  { value: "yearly", label: "Yearly subscription", per: "year" },
];
export type ProductBilling = { cycle: BillingCycle; price: number | null; trialDays: number };

/** "₹499 / month · 7-day free trial" (null for one-time products). Pass the product's own price as the fallback. */
export function billingLabel(b: ProductBilling | null | undefined, fallbackPrice?: unknown): string | null {
  if (!b || b.cycle === "one_time") return null;
  const per = BILLING_CYCLES.find((c) => c.value === b.cycle)?.per ?? "";
  const price = b.price ?? Number(fallbackPrice);
  const amount = Number.isFinite(price) && price > 0 ? formatINR(price) : "";
  return `${amount ? `${amount} / ` : "per "}${per}${b.trialDays > 0 ? ` · ${b.trialDays}-day free trial` : ""}`;
}
