import "server-only";
import { exec, one, transaction } from "@/lib/db";
import { checkCoupon, redeemCoupon } from "./coupons";
import { productsForCheckout } from "./queries";

// One place that creates an MLM shop order (order_list + order_items + mlm_orders [+ service tracking]) from server-side prices.
export type Recipient = { name: string; phone: string; address: string; city: string; state: string; pincode: string };
export type CreateOrder = {
  memberId: number;
  kind: "mlm" | "repurchase";
  purpose: "join" | "team" | "personal";
  lines: { id: number; qty: number }[];
  recipient: Recipient;
  deliverTo: "self" | "other";
  payment: "cod" | "online";
  couponCode?: string | null;
};
export type CreateResult = { ok: true; orderId: number; code: string; total: number; discount: number } | { ok: false; error: string };

export async function createMlmOrder(d: CreateOrder): Promise<CreateResult> {
  const products = await productsForCheckout(d.lines.map((i) => i.id));
  const byId = new Map(products.map((p) => [p.id, p]));
  const lines: { id: number; name: string; qty: number; price: number; commission: number; service: boolean }[] = [];
  for (const it of d.lines) {
    const p = byId.get(it.id);
    if (!p) return { ok: false, error: "One of the products is no longer available." };
    if (d.kind === "mlm" && (p.channel !== "mlm_special" || !p.approved)) return { ok: false, error: `${p.name} isn't an MLM product.` };
    if (d.kind === "repurchase" && (p.channel !== "b2b" || it.qty < p.moq)) return { ok: false, error: `${p.name} can't be ordered that way.` };
    if (p.kind !== "service" && p.stock > 0 && it.qty > p.stock) return { ok: false, error: `Only ${p.stock} of ${p.name} left.` };
    lines.push({ id: p.id, name: p.name, qty: it.qty, price: p.price, commission: p.commission, service: p.kind === "service" });
  }
  const subtotal = Math.round(lines.reduce((t, l) => t + l.price * l.qty, 0) * 100) / 100;
  const member = await one<{ user_id: string; name: string; email: string | null; mobile: string }>("SELECT user_id, name, email, mobile FROM m_vendor_list WHERE id = ?", [d.memberId]);
  if (!member) return { ok: false, error: "Your member account wasn't found." };
  const address = `${d.recipient.address}, ${d.recipient.city}, ${d.recipient.state} ${d.recipient.pincode}`.trim();
  const expected = d.purpose === "personal" ? 0 : lines.reduce((t, l) => t + l.commission * l.qty, 0);
  try {
    return await transaction(async (conn) => {
      let discount = 0;
      let couponId: number | null = null;
      if (d.couponCode?.trim()) {
        const c = await checkCoupon(d.couponCode, d.memberId, "products", subtotal, conn);
        if (!c.ok) throw new Error(`COUPON:${c.error}`);
        discount = c.discount;
        couponId = c.coupon.id;
      }
      const total = Math.round((subtotal - discount) * 100) / 100;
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
          d.recipient.name,
          member.email ?? "",
          d.recipient.phone,
          JSON.stringify(lines.map((l) => ({ id: l.id, name: l.name, price: l.price, qty: l.qty }))),
          d.payment,
          member.name,
          member.email ?? "",
          member.mobile,
          [d.purpose === "join" ? "Joining order" : d.purpose === "personal" ? "Personal purchase" : d.deliverTo === "other" ? `For ${d.recipient.name}` : "MLM order", couponId ? `Coupon ${d.couponCode!.trim().toUpperCase()} −₹${discount}` : null].filter(Boolean).join(" · "),
          d.deliverTo === "self" ? 1 : 0,
        ],
        conn,
      );
      const code = `SKY-M${3000 + insertId}`;
      await exec("UPDATE order_list SET code = ? WHERE id = ?", [code, insertId], conn);
      for (const l of lines) {
        const { insertId: itemId } = await exec(
          `INSERT INTO order_items (order_id, product_id, product_name, product_price, subtotal, product_data, quantity, price, total, date_created)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
          [insertId, l.id, l.name, String(l.price), String(l.price * l.qty), JSON.stringify({ mlm: d.kind, purpose: d.purpose }).slice(0, 150), l.qty, l.price, l.price * l.qty],
          conn,
        );
        if (l.service) await exec("INSERT INTO mlm_service_tracking (order_id, order_item_id, item_name, step, status) VALUES (?, ?, ?, 'Booked — our team will call you to schedule it', 'pending')", [insertId, itemId, l.name], conn);
        else await exec("UPDATE product_list SET stock = GREATEST(CAST(stock AS SIGNED) - ?, 0) WHERE id = ?", [l.qty, l.id], conn);
      }
      await exec(
        "INSERT INTO mlm_orders (order_id, member_id, kind, deliver_to, purpose, coupon_code, discount, commission_total) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [insertId, d.memberId, d.kind, d.deliverTo, d.purpose, couponId ? d.couponCode!.trim().toUpperCase() : null, discount, expected],
        conn,
      );
      await exec("INSERT INTO order_status_log (order_id, status, notes) VALUES (?, '0', ?)", [insertId, d.payment === "cod" ? "Order placed · pay on delivery" : "Order placed · waiting for online payment"], conn);
      if (couponId) await redeemCoupon(conn, couponId, d.memberId, `order:${insertId}`, discount);
      return { ok: true as const, orderId: insertId, code, total, discount };
    });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("COUPON:")) return { ok: false, error: e.message.slice(7) };
    throw e;
  }
}

/** Sign-up by product link: the new member's joining order (their product, paid after sign-up). */
export async function createJoinOrder(memberId: number, productId: number): Promise<CreateResult> {
  const m = await one<{ name: string; mobile: string; city: string | null; state: string | null }>("SELECT name, mobile, city, state FROM m_vendor_list WHERE id = ?", [memberId]);
  if (!m) return { ok: false, error: "Member not found." };
  return createMlmOrder({
    memberId, kind: "mlm", purpose: "join", lines: [{ id: productId, qty: 1 }], deliverTo: "self", payment: "online",
    recipient: { name: m.name, phone: m.mobile || "0000000000", address: "Address to be confirmed with our team", city: m.city ?? "", state: m.state ?? "", pincode: "" },
  });
}
