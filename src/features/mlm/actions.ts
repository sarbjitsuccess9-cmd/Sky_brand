"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one, transaction } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { getSetting } from "@/lib/settings";
import { holdWithdrawal, placeWaitingMember } from "./engine";
import { productsForCheckout } from "./queries";

// Member actions for /network. Every action reads the member id from the session (role "network").
export type MlmFormState = { ok?: boolean; error?: string; message?: string; orderId?: number } | undefined;

const Checkout = z.object({
  kind: z.enum(["mlm", "repurchase"]),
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
    kind: fd.get("kind"),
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

  const products = await productsForCheckout(d.items.map((i) => i.id));
  const byId = new Map(products.map((p) => [p.id, p]));
  const lines: { id: number; name: string; qty: number; price: number; commission: number; service: boolean }[] = [];
  for (const it of d.items) {
    const p = byId.get(it.id);
    if (!p) return { error: "One of the products is no longer available." };
    if (d.kind === "mlm" && (p.channel !== "mlm_special" || !p.approved)) return { error: `${p.name} isn't an MLM product.` };
    if (d.kind === "repurchase") {
      if (p.channel !== "b2b") return { error: `${p.name} isn't available for repurchase.` };
      if (it.qty < p.moq) return { error: `${p.name} needs at least ${p.moq} units (MOQ).` };
    }
    if (p.kind !== "service" && p.stock > 0 && it.qty > p.stock) return { error: `Only ${p.stock} of ${p.name} left.` };
    lines.push({ id: p.id, name: p.name, qty: it.qty, price: p.price, commission: d.kind === "mlm" ? p.commission : 0, service: p.kind === "service" });
  }
  const total = Math.round(lines.reduce((t, l) => t + l.price * l.qty, 0) * 100) / 100;
  const commission = lines.reduce((t, l) => t + l.commission * l.qty, 0);
  const member = await one<{ user_id: string; name: string; email: string | null; mobile: string }>("SELECT user_id, name, email, mobile FROM m_vendor_list WHERE id = ?", [s.uid]);
  if (!member) return { error: "Your member account wasn't found." };
  const address = `${d.address}, ${d.city}, ${d.state} ${d.pincode}`;

  const orderId = await transaction(async (conn) => {
    const { insertId } = await exec(
      `INSERT INTO order_list
         (code, client_id, user_type, order_type, source, source_user_id, vendor_id, total_amount, delivery_address,
          recipient_name, recipient_email, recipient_phone, order_items, payment_method, payment_status,
          customer_name, customer_email, customer_mobile, notes, is_self_order, status, date_created)
       VALUES (?, NULL, 'network', ?, 'sky_mlm', ?, NULL, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, 0, NOW())`,
      [
        `TMP-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        d.kind === "mlm" ? "mlm" : "mlm_repurchase",
        member.user_id,
        total,
        address,
        d.name,
        member.email ?? "",
        d.phone,
        JSON.stringify(lines.map((l) => ({ id: l.id, name: l.name, price: l.price, qty: l.qty }))),
        d.payment,
        member.name,
        member.email ?? "",
        member.mobile,
        d.deliverTo === "other" ? `Gift / order for ${d.name}` : "MLM order",
        d.deliverTo === "self" ? 1 : 0,
      ],
      conn,
    );
    await exec("UPDATE order_list SET code = ? WHERE id = ?", [`SKY-M${3000 + insertId}`, insertId], conn);
    for (const l of lines) {
      const { insertId: itemId } = await exec(
        `INSERT INTO order_items (order_id, product_id, product_name, product_price, subtotal, product_data, quantity, price, total, date_created)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
        [insertId, l.id, l.name, String(l.price), String(l.price * l.qty), JSON.stringify({ mlm: d.kind, commission: l.commission }).slice(0, 150), l.qty, l.price, l.price * l.qty],
        conn,
      );
      if (l.service) {
        await exec("INSERT INTO mlm_service_tracking (order_id, order_item_id, item_name, step, status) VALUES (?, ?, ?, 'Booked — our team will call you to schedule it', 'pending')", [insertId, itemId, l.name], conn);
      } else {
        await exec("UPDATE product_list SET stock = GREATEST(CAST(stock AS SIGNED) - ?, 0) WHERE id = ?", [l.qty, l.id], conn);
      }
    }
    await exec("INSERT INTO mlm_orders (order_id, member_id, kind, deliver_to, commission_total) VALUES (?, ?, ?, ?, ?)", [insertId, s.uid, d.kind, d.deliverTo, commission], conn);
    await exec("INSERT INTO order_status_log (order_id, status, notes) VALUES (?, '0', ?)", [
      insertId,
      d.payment === "cod" ? "Order placed · pay on delivery" : "Order placed · waiting for online payment",
    ], conn);
    return insertId;
  });
  revalidatePath("/network/orders");
  return { ok: true, orderId, message: "Order placed" };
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
