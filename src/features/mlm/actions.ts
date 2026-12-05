"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one, transaction } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { getSetting } from "@/lib/settings";
import { holdWithdrawal, placeWaitingMember } from "./engine";
import { checkCoupon } from "./coupons";
import { createMlmOrder } from "./orders";

// Member actions for /network. Every action reads the member id from the session (role "network").
export type MlmFormState = { ok?: boolean; error?: string; message?: string; orderId?: number } | undefined;

const Checkout = z.object({
  kind: z.literal("mlm"),
  items: z.array(z.object({ id: z.number().int().positive(), qty: z.number().int().min(1).max(10_000) })).min(1).max(40),
  deliverTo: z.enum(["self", "other"]),
  name: z.string().trim().min(2, "Who should receive it?").max(120),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number"),
  address: z.string().trim().min(8, "Add the full delivery address").max(500),
  city: z.string().trim().min(2, "City").max(80),
  state: z.string().trim().min(2, "State").max(60),
  pincode: z.string().trim().regex(/^\d{6}$/, "6-digit pincode"),
  payment: z.enum(["cod", "online"]),
});

export async function placeMlmOrderAction(_prev: MlmFormState, fd: FormData): Promise<MlmFormState> {
  const s = await requireRole("network", "/network/shop");
  let items: unknown = [];
  try {
    items = JSON.parse(String(fd.get("items") ?? "[]"));
  } catch {
    return { error: "Your cart couldn't be read — please add the products again." };
  }
  const v = Checkout.safeParse({
    kind: "mlm",
    items,
    deliverTo: fd.get("deliverTo"),
    name: fd.get("name"),
    phone: fd.get("phone"),
    address: fd.get("address"),
    city: fd.get("city"),
    state: fd.get("state"),
    pincode: fd.get("pincode"),
    payment: fd.get("payment"),
  });
  if (!v.success) return { error: v.error.issues[0]?.message ?? "Check the form." };
  const d = v.data;
  // "Buy for myself" stays apart: it makes an order and tracking but no team volume. Ordering for someone else is a team order.
  const r = await createMlmOrder({
    memberId: s.uid,
    kind: "mlm",
    purpose: d.deliverTo === "other" ? "team" : "personal",
    lines: d.items,
    recipient: { name: d.name, phone: d.phone, address: d.address, city: d.city, state: d.state, pincode: d.pincode },
    deliverTo: d.deliverTo,
    payment: d.payment,
    couponCode: String(fd.get("coupon") ?? "") || null,
  });
  if (!r.ok) return { error: r.error };
  revalidatePath("/network/orders");
  revalidatePath("/network/purchases");
  return { ok: true, orderId: r.orderId, message: "Order placed" };
}

/** Checkout coupon preview (the real check runs again when the order is created). */
export async function previewCouponAction(code: string, scope: "products" | "services" | "franchise", subtotal: number): Promise<{ ok: boolean; message: string; discount: number }> {
  const s = await requireRole("network", "/network/shop");
  const r = await checkCoupon(String(code).slice(0, 40), s.uid, scope, Math.max(0, Number(subtotal) || 0));
  return r.ok ? { ok: true, discount: r.discount, message: `${r.coupon.code} applied — you save ₹${r.discount}` } : { ok: false, discount: 0, message: r.error };
}

const Withdraw = z.object({ amount: z.coerce.number().positive("Enter an amount").max(10_000_000) });

export async function requestWithdrawalAction(_prev: MlmFormState, fd: FormData): Promise<MlmFormState> {
  const s = await requireRole("network", "/network/wallet");
  const v = Withdraw.safeParse({ amount: fd.get("amount") });
  if (!v.success) return { error: v.error.issues[0]?.message };
  const amount = Math.round(v.data.amount * 100) / 100;
  const min = Number(await getSetting("mlm_min_withdrawal", "500")) || 500;
  if (amount < min) return { error: `The smallest withdrawal is ₹${min}.` };
  const m = await one<{ is_kyc_verified: number; upi_id: string | null; bank_account_holder_name: string | null; bank_name: string | null; bank_account_number: string | null; bank_ifsc_code: string | null }>(
    "SELECT is_kyc_verified, upi_id, bank_account_holder_name, bank_name, bank_account_number, bank_ifsc_code FROM m_vendor_list WHERE id = ?",
    [s.uid],
  );
  if (!m) return { error: "Member not found." };
  if ((await getSetting("mlm_require_kyc", "1")) === "1" && !m.is_kyc_verified) return { error: "Complete KYC first — payouts need verified PAN and Aadhaar. Our support team can help." };
  if (!m.upi_id && !m.bank_account_number) return { error: "Add a UPI ID or bank account in your profile first." };
  const snapshot = JSON.stringify({
    holder: m.bank_account_holder_name,
    bank: m.bank_name,
    account: m.bank_account_number ? `XXXX${m.bank_account_number.slice(-4)}` : null,
    ifsc: m.bank_ifsc_code,
    upi: m.upi_id,
  });
  try {
    const id = await holdWithdrawal(s.uid, amount, snapshot);
    revalidatePath("/network", "layout");
    return { ok: true, message: `Withdrawal #${id} requested — usually paid within 2 working days.` };
  } catch (e) {
    if (e instanceof Error && e.message === "INSUFFICIENT") return { error: "That's more than your available balance." };
    throw e;
  }
}

const Place = z.object({ memberId: z.number().int().positive(), parentId: z.number().int().positive(), side: z.enum(["L", "R"]) });

/** Drag-and-drop (or tap) placement of a waiting direct into an open seat. Ownership, downline and free-slot checks live in placeWaitingMember. */
export async function placeMemberAction(input: { memberId: number; parentId: number; side: "L" | "R" }): Promise<{ ok: boolean; message: string }> {
  const s = await requireRole("network", "/network/tree");
  const v = Place.safeParse(input);
  if (!v.success) return { ok: false, message: "Choose a person and an open seat." };
  const r = await placeWaitingMember(s.uid, v.data.memberId, v.data.parentId, v.data.side);
  if (r.ok) revalidatePath("/network", "layout");
  return r;
}
