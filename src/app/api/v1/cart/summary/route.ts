import { z } from "zod";
import { priceCart, sanitizeDest } from "@/features/orders/pricing";
import { abs } from "@/features/appsupport/dto";
import { OPTIONS, body, route } from "../../_lib/http";

export { OPTIONS };
const schema = z.object({
  items: z.array(z.object({ id: z.number().int().positive(), qty: z.number().int().positive().max(999) })).max(60),
  coupon: z.string().trim().max(30).optional(),
  state: z.string().max(60).optional(),
  city: z.string().max(60).optional(),
});

// POST /api/v1/cart/summary { items:[{id,qty}], coupon?, state?, city? } → live prices, delivery, discounts, issues. The cart itself lives on the
// device (like the web); the server never trusts the client's prices. Placing the order stays on the checkout page (Razorpay).
export const POST = route({ perMinute: 60 }, async ({ req }) => {
  const b = await body(req, schema);
  const c = await priceCart(b.items, b.coupon || null, undefined, false, sanitizeDest(b.state, b.city));
  return {
    data: {
      lines: c.lines.map((l) => ({ id: l.id, name: l.name, image: abs(l.image), price: l.price, mrp: l.regular, qty: l.qty, requested_qty: l.requestedQty, stock: l.stock, available: l.available, seller: l.seller, line_total: l.lineTotal, issue: l.issue ?? null, blocked: l.blocked ?? null })),
      item_count: c.itemCount,
      mrp_total: c.mrpTotal,
      subtotal: c.subtotal,
      savings: c.savings,
      coupon: c.coupon,
      coupon_discount: c.couponDiscount,
      coupon_error: c.couponError ?? null,
      shipping: c.shipping,
      free_shipping_left: c.freeShippingLeft,
      total: c.total,
      issues: c.issues,
      blocked: c.blocked,
      checkout_path: "/checkout",
    },
  };
});
