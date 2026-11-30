import "server-only";
import type { PoolConnection } from "mysql2/promise";
import { query } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { toNumber } from "@/lib/format";

// The single place that turns a cart (ids + quantities) into money, using live MySQL prices and stock.
// Used by /cart (display) and by placeOrderAction (authoritative). The browser's prices are never trusted.

export type CartInput = { id: number; qty: number }[];

export type PricedLine = {
  id: number;
  name: string;
  image: string;
  price: number;
  regular: number;
  qty: number;
  requestedQty: number;
  stock: number;
  available: boolean;
  ebVendorId: number | null;
  seller: string;
  lineTotal: number;
  issue?: string;
};

export type PricedCart = {
  lines: PricedLine[];
  itemCount: number;
  mrpTotal: number;
  subtotal: number;
  savings: number;
  coupon: string | null;
  couponDiscount: number;
  couponError?: string;
  shipping: number;
  freeShippingOver: number;
  total: number;
  issues: string[];
};

export const COUPONS: Record<string, { label: string; percent: number; max: number; minSubtotal: number }> = {
  SKYFIRST: { label: "10% off your first order (up to ₹500)", percent: 10, max: 500, minSubtotal: 0 },
};

export function sanitizeCart(raw: unknown): CartInput {
  if (!Array.isArray(raw)) return [];
  const map = new Map<number, number>();
  for (const it of raw.slice(0, 60)) {
    const id = Number((it as { id?: unknown })?.id);
    const qty = Math.floor(Number((it as { qty?: unknown })?.qty));
    if (Number.isInteger(id) && id > 0 && qty > 0) map.set(id, Math.min(99, (map.get(id) ?? 0) + qty));
  }
  return [...map.entries()].map(([id, qty]) => ({ id, qty }));
}

type ProductRow = {
  id: number;
  name: string;
  price: string;
  reg_price: string;
  stock: string;
  image_path: string;
  status: number;
  delete_flag: number;
  eb_vendor_id: number | null;
  seller: string;
  vendor_active: number | null;
};

export async function priceCart(items: CartInput, couponCode?: string | null, conn?: PoolConnection, lock = false): Promise<PricedCart> {
  const settings = await getSettings();
  const freeOver = toNumber(settings.free_shipping_over || 999);
  const flat = toNumber(settings.flat_shipping || 79);
  const issues: string[] = [];
  const ids = items.map((i) => i.id);
  const rows = ids.length
    ? await query<ProductRow>(
        `SELECT p.id, p.name, p.price, p.reg_price, p.stock, p.image_path, p.status, p.delete_flag, p.eb_vendor_id,
                COALESCE(e.business_name, 'Sky Brand Official') AS seller, e.is_active AS vendor_active
         FROM product_list p LEFT JOIN eb_vendor_list e ON e.id = p.eb_vendor_id
         WHERE p.id IN (?) ${lock ? "FOR UPDATE" : ""}`,
        [ids],
        conn,
      )
    : [];

  const lines: PricedLine[] = [];
  for (const it of items) {
    const r = rows.find((x) => x.id === it.id);
    if (!r) {
      issues.push("An item in your cart is no longer available and was skipped.");
      continue;
    }
    const price = toNumber(r.price);
    const regular = Math.max(price, toNumber(r.reg_price));
    const stock = Math.max(0, Math.floor(toNumber(r.stock)));
    const live = r.status === 1 && r.delete_flag === 0 && r.vendor_active !== 0;
    let qty = it.qty;
    let issue: string | undefined;
    if (!live || stock === 0) {
      qty = 0;
      issue = "Out of stock";
      issues.push(`${r.name} is out of stock right now.`);
    } else if (qty > stock) {
      qty = stock;
      issue = `Only ${stock} left`;
      issues.push(`Only ${stock} of ${r.name} left — we adjusted the quantity.`);
    }
    lines.push({
      id: r.id,
      name: r.name,
      image: r.image_path,
      price,
      regular,
      qty,
      requestedQty: it.qty,
      stock,
      available: qty > 0,
      ebVendorId: r.eb_vendor_id,
      seller: r.seller,
      lineTotal: price * qty,
      issue,
    });
  }

  const buyable = lines.filter((l) => l.available);
  const subtotal = buyable.reduce((n, l) => n + l.lineTotal, 0);
  const mrpTotal = buyable.reduce((n, l) => n + l.regular * l.qty, 0);

  let coupon: string | null = null;
  let couponDiscount = 0;
  let couponError: string | undefined;
  const code = (couponCode ?? "").trim().toUpperCase();
  if (code) {
    const c = COUPONS[code];
    if (!c) couponError = "That code isn't valid. Try SKYFIRST for 10% off your first order.";
    else if (subtotal < c.minSubtotal) couponError = `Add items worth ₹${c.minSubtotal} to use this code.`;
    else {
      coupon = code;
      couponDiscount = Math.min(c.max, Math.round((subtotal * c.percent) / 100));
    }
  }

  const shipping = subtotal === 0 || subtotal >= freeOver ? 0 : flat;
  return {
    lines,
    itemCount: buyable.reduce((n, l) => n + l.qty, 0),
    mrpTotal,
    subtotal,
    savings: mrpTotal - subtotal,
    coupon,
    couponDiscount,
    couponError,
    shipping,
    freeShippingOver: freeOver,
    total: Math.max(0, subtotal - couponDiscount + shipping),
    issues,
  };
}
