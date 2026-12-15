import "server-only";
import type { PoolConnection } from "mysql2/promise";
import { query } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { toNumber } from "@/lib/format";
import { getSession } from "@/lib/session"; // PX
import { shopCoupons } from "@/features/coupons/core"; // PX
import { CHANNEL_JOIN, CHANNEL_SQL, moqOf, SELLER_ID_SQL, SELLER_JOINS, SELLER_LIVE_SQL, SELLER_NAME_SQL, SELLER_ROLE_SQL, type Channel, type SellerRole } from "@/features/catalog/channels";

// The single place that turns a cart (ids + quantities) into money, using live MySQL prices and stock.
// Used by /cart (display), /checkout (with the delivery address) and placeOrderAction (authoritative).
// The browser's prices are never trusted.
//
// Delivery is priced per seller parcel:
//   sky / entrepreneur products → one parcel on the site rule (settings.flat_shipping, free over settings.free_shipping_over)
//   vendor / retailer products  → one parcel per seller on their Seller Hub rules (seller_shipping_rates):
//       product + city → product + state → product default → store + city → store + state → store default → seller_profiles
//   A parcel pays the highest charge among its items; it's free when the parcel total reaches that rule's free_over.
// Delivery areas (seller_product_regions): product rows, else store-wide rows, else everywhere.
// B2B products must be ordered in at least their MOQ (sky_product_channels.moq).

export type CartInput = { id: number; qty: number }[];
export type Destination = { state: string; city: string } | null;

export type PricedLine = {
  id: number;
  name: string;
  image: string;
  price: number;
  regular: number;
  qty: number;
  requestedQty: number;
  stock: number;
  available: boolean; // in stock and live
  ebVendorId: number | null;
  seller: string;
  sellerRole: SellerRole;
  sellerId: number;
  channel: Channel;
  moq: number;
  lineTotal: number;
  issue?: string;
  /** Can't be ordered as is: "region" = not delivered to the address, "moq" = below the minimum order. */
  blocked?: "region" | "moq";
};

export type ShipGroup = {
  key: string; // "sky" | "vendor:12" | "retailer:7"
  seller: string;
  sellerRole: SellerRole;
  sellerId: number;
  itemsTotal: number;
  charge: number;
  freeOver: number | null;
  etaDays: number | null;
  rule: string;
  lineIds: number[];
};

export type PricedCart = {
  lines: PricedLine[];
  groups: ShipGroup[];
  itemCount: number;
  mrpTotal: number;
  subtotal: number;
  savings: number;
  coupon: string | null;
  couponDiscount: number;
  couponError?: string;
  /** sky_coupons ids applied (PX) — recorded as redemptions inside the order transaction. */
  couponIds?: number[];
  shipping: number;
  freeShippingOver: number; // site rule (sky parcel) — used by the "add ₹x for free delivery" bar
  freeShippingLeft: number; // how much more the sky parcel needs for free delivery (0 = free / no sky parcel)
  total: number;
  issues: string[];
  blocked: boolean; // true while any line is blocked (region / MOQ) — checkout refuses until it's fixed
  dest: Destination;
};

export const COUPONS: Record<string, { label: string; percent: number; max: number; minSubtotal: number }> = {
  SKYFIRST: { label: "10% off your first order (up to ₹500)", percent: 10, max: 500, minSubtotal: 0 },
};

const MAX_QTY = 9999;

export function sanitizeCart(raw: unknown): CartInput {
  if (!Array.isArray(raw)) return [];
  const map = new Map<number, number>();
  for (const it of raw.slice(0, 60)) {
    const id = Number((it as { id?: unknown })?.id);
    const qty = Math.floor(Number((it as { qty?: unknown })?.qty));
    if (Number.isInteger(id) && id > 0 && qty > 0) map.set(id, Math.min(MAX_QTY, (map.get(id) ?? 0) + qty));
  }
  return [...map.entries()].map(([id, qty]) => ({ id, qty }));
}

export function sanitizeDest(state: unknown, city: unknown): Destination {
  const s = String(state ?? "").trim().slice(0, 60);
  const c = String(city ?? "").trim().slice(0, 80);
  return s ? { state: s, city: c } : null;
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
  delivery_free: number | null;
  seller: string;
  seller_role: SellerRole;
  seller_id: number;
  seller_live: number;
  channel: Channel;
  moq: number | null;
  approved: number | null;
};

export type RateRow = { seller_role: string; seller_id: number; product_id: number | null; state: string | null; city: string | null; charge: string; free_over: string | null; eta_days: number | null };
export type RegionRow = { seller_role: string; seller_id: number; product_id: number | null; state: string; city: string };
export type ProfileRow = { seller_role: string; seller_id: number; default_courier_charge: string; free_shipping_over: string | null; default_eta_days: number | null };

export const same = (a: string | null | undefined, b: string | null | undefined) => (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();

/** Most specific courier rule for one item (see the order at the top of the file). */
export function pickRate(rates: RateRow[], productId: number, dest: Destination): { rate: RateRow; label: string } | null {
  const tiers: [(r: RateRow) => boolean, string][] = [];
  for (const scope of ["product", "store"] as const) {
    const inScope = (r: RateRow) => (scope === "product" ? r.product_id === productId : r.product_id === null);
    const tag = scope === "product" ? "Product" : "Store";
    if (dest?.city) tiers.push([(r) => inScope(r) && !!r.city && same(r.city, dest.city) && (!r.state || same(r.state, dest.state)), `${tag} rate · ${dest.city}`]);
    if (dest) tiers.push([(r) => inScope(r) && !r.city && !!r.state && same(r.state, dest.state), `${tag} rate · ${dest.state}`]);
    tiers.push([(r) => inScope(r) && !r.city && !r.state, `${tag} default rate`]);
  }
  for (const [test, label] of tiers) {
    const hit = rates.find(test);
    if (hit) return { rate: hit, label };
  }
  return null;
}

/** Delivery areas for one item: product rows, else store-wide rows, else everywhere. */
function deliverable(regions: RegionRow[], productId: number, dest: Destination): boolean | null {
  const own = regions.filter((r) => r.product_id === productId);
  const list = own.length ? own : regions.filter((r) => r.product_id === null);
  if (!list.length) return true;
  if (!dest) return null; // restricted, but we don't know the address yet
  return list.some((r) => same(r.state, dest.state) && (!r.city || same(r.city, dest.city)));
}

export async function priceCart(items: CartInput, couponCode?: string | null, conn?: PoolConnection, lock = false, dest: Destination = null): Promise<PricedCart> {
  const settings = await getSettings();
  const freeOver = toNumber(settings.free_shipping_over || 999);
  const flat = toNumber(settings.flat_shipping || 79);
  const issues: string[] = [];
  const ids = items.map((i) => i.id);
  const rows = ids.length
    ? await query<ProductRow>(
        `SELECT p.id, p.name, p.price, p.reg_price, p.stock, p.image_path, p.status, p.delete_flag, p.eb_vendor_id, p.delivery_free,
                ${SELLER_NAME_SQL} AS seller, ${SELLER_ROLE_SQL} AS seller_role, ${SELLER_ID_SQL} AS seller_id,
                (${SELLER_LIVE_SQL}) AS seller_live, ${CHANNEL_SQL} AS channel, pc.moq, pc.approved
         FROM product_list p ${SELLER_JOINS} ${CHANNEL_JOIN}
         WHERE p.id IN (?) ${lock ? "FOR UPDATE" : ""}`,
        [ids],
        conn,
      )
    : [];

  // Seller Hub rules for the sellers in this cart
  const sellers = [...new Map(rows.filter((r) => r.seller_role === "vendor" || r.seller_role === "retailer").map((r) => [`${r.seller_role}:${r.seller_id}`, r])).values()];
  const sellerCond = sellers.map(() => "(seller_role = ? AND seller_id = ?)").join(" OR ");
  const sellerParams = sellers.flatMap((r) => [r.seller_role, r.seller_id]);
  const [rates, regions, profiles] = sellers.length
    ? await Promise.all([
        query<RateRow>(`SELECT seller_role, seller_id, product_id, state, city, charge, free_over, eta_days FROM seller_shipping_rates WHERE ${sellerCond}`, sellerParams, conn),
        query<RegionRow>(`SELECT seller_role, seller_id, product_id, state, city FROM seller_product_regions WHERE ${sellerCond}`, sellerParams, conn),
        query<ProfileRow>(`SELECT seller_role, seller_id, default_courier_charge, free_shipping_over, default_eta_days FROM seller_profiles WHERE ${sellerCond}`, sellerParams, conn),
      ])
    : [[], [], []];
  const ofSeller = <T extends { seller_role: string; seller_id: number }>(xs: T[], role: string, id: number) => xs.filter((x) => x.seller_role === role && Number(x.seller_id) === Number(id));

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
    const moq = moqOf(r.channel, r.moq);
    const live = r.status === 1 && r.delete_flag === 0 && Number(r.seller_live) === 1 && (r.approved === null || Number(r.approved) === 1);
    let qty = it.qty;
    let issue: string | undefined;
    let blocked: PricedLine["blocked"];
    if (!live || stock === 0 || stock < moq) {
      qty = 0;
      issue = "Out of stock";
      issues.push(`${r.name} is out of stock right now.`);
    } else if (qty > stock) {
      qty = stock;
      issue = `Only ${stock} left`;
      issues.push(`Only ${stock} of ${r.name} left — we adjusted the quantity.`);
    }
    if (qty > 0 && qty < moq) {
      blocked = "moq";
      issue = `Minimum order ${moq} units`;
      issues.push(`${r.name} is a bulk product — order at least ${moq} units.`);
    }
    if (qty > 0 && !blocked && (r.seller_role === "vendor" || r.seller_role === "retailer")) {
      const ok = deliverable(ofSeller(regions, r.seller_role, r.seller_id), r.id, dest);
      if (ok === false) {
        blocked = "region";
        issue = `Not delivered to ${dest?.city || dest?.state}`;
        issues.push(`${r.name} isn't delivered to ${[dest?.city, dest?.state].filter(Boolean).join(", ")}. Remove it or change the address.`);
      } else if (ok === null) {
        issue = "Delivers to selected areas";
      }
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
      sellerRole: r.seller_role,
      sellerId: Number(r.seller_id),
      channel: r.channel,
      moq,
      lineTotal: price * qty,
      issue,
      blocked,
    });
  }

  const buyable = lines.filter((l) => l.available);
  const subtotal = buyable.reduce((n, l) => n + l.lineTotal, 0);
  const mrpTotal = buyable.reduce((n, l) => n + l.regular * l.qty, 0);

  // ── Parcels ──
  const groups: ShipGroup[] = [];
  const skyLines = buyable.filter((l) => l.sellerRole === "sky" || l.sellerRole === "entrepreneur");
  let freeShippingLeft = 0;
  if (skyLines.length) {
    const t = skyLines.reduce((n, l) => n + l.lineTotal, 0);
    const charge = t >= freeOver ? 0 : flat;
    freeShippingLeft = charge ? Math.max(0, freeOver - t) : 0;
    const names = [...new Set(skyLines.map((l) => l.seller))];
    groups.push({
      key: "sky",
      seller: names.length === 1 ? names[0]! : "Sky Brand & partner stores",
      sellerRole: "sky",
      sellerId: 0,
      itemsTotal: t,
      charge,
      freeOver,
      etaDays: 5,
      rule: charge ? `Flat ₹${flat} · free over ₹${freeOver}` : `Free over ₹${freeOver}`,
      lineIds: skyLines.map((l) => l.id),
    });
  }
  for (const s of sellers) {
    const mine = buyable.filter((l) => l.sellerRole === s.seller_role && l.sellerId === Number(s.seller_id));
    if (!mine.length) continue;
    const t = mine.reduce((n, l) => n + l.lineTotal, 0);
    const sRates = ofSeller(rates, s.seller_role, s.seller_id);
    const prof = ofSeller(profiles, s.seller_role, s.seller_id)[0];
    const profCharge = prof ? toNumber(prof.default_courier_charge) : 60;
    const profFree = prof ? (prof.free_shipping_over === null ? null : toNumber(prof.free_shipping_over)) : 999;
    const profEta = prof?.default_eta_days ?? 5;
    let best = { charge: 0, freeOver: profFree as number | null, eta: profEta as number | null, label: "Free delivery" };
    let any = false;
    let maxEta = 0;
    for (const l of mine) {
      const row = rows.find((x) => x.id === l.id);
      const picked = pickRate(sRates, l.id, dest);
      const c = picked ? { charge: toNumber(picked.rate.charge), freeOver: picked.rate.free_over === null ? null : toNumber(picked.rate.free_over), eta: picked.rate.eta_days ?? profEta, label: picked.label } : { charge: profCharge, freeOver: profFree, eta: profEta, label: "Store default" };
      maxEta = Math.max(maxEta, c.eta ?? 0);
      if (Number(row?.delivery_free) === 1) continue; // seller marked this product free to ship
      if (!any || c.charge > best.charge) best = c;
      any = true;
    }
    const free = !any || best.charge === 0 || (best.freeOver !== null && t >= best.freeOver);
    groups.push({
      key: `${s.seller_role}:${s.seller_id}`,
      seller: s.seller,
      sellerRole: s.seller_role,
      sellerId: Number(s.seller_id),
      itemsTotal: t,
      charge: free ? 0 : best.charge,
      freeOver: best.freeOver,
      etaDays: maxEta || null,
      rule: !any ? "Free delivery" : free && best.charge > 0 ? `Free over ₹${best.freeOver}` : best.label,
      lineIds: mine.map((l) => l.id),
    });
  }
  const shipping = groups.reduce((n, g) => n + g.charge, 0);

  let coupon: string | null = null;
  let couponDiscount = 0;
  let couponError: string | undefined;
  const code = (couponCode ?? "").trim().toUpperCase();
  let couponIds: number[] | undefined;
  const builtIn = code ? COUPONS[code] : undefined;
  if (builtIn) {
    if (subtotal < builtIn.minSubtotal) couponError = `Add items worth ₹${builtIn.minSubtotal} to use this code.`;
    else {
      coupon = code;
      couponDiscount = Math.min(builtIn.max, Math.round((subtotal * builtIn.percent) / 100));
    }
  } else if (buyable.length) {
    // PX: DB-backed coupons (admin → Coupons): targeting, caps, limits, stacking and auto-apply campaigns, all worked out here on the server.
    const s = await getSession().catch(() => null);
    const cats = await query<{ id: number; category_id: number | null }>("SELECT id, category_id FROM product_list WHERE id IN (?)", [buyable.map((l) => l.id)], conn);
    const catOf = new Map(cats.map((r) => [Number(r.id), r.category_id == null ? null : Number(r.category_id)]));
    const r = await shopCoupons(code, { user: s ? { role: s.role, id: s.uid } : null, subtotal, lines: buyable.map((l) => ({ productId: l.id, categoryId: catOf.get(l.id) ?? null, amount: l.lineTotal })), state: dest?.state, conn, lock });
    if (r?.ok) {
      coupon = r.label;
      couponDiscount = Math.min(r.discount, subtotal);
      couponIds = r.couponIds;
    } else if (r && !r.ok) couponError = r.error;
  } else if (code) couponError = "That code isn't valid. Try SKYFIRST for 10% off your first order.";

  return {
    lines,
    groups,
    itemCount: buyable.reduce((n, l) => n + l.qty, 0),
    mrpTotal,
    subtotal,
    savings: mrpTotal - subtotal,
    coupon,
    couponDiscount,
    couponError,
    couponIds,
    shipping,
    freeShippingOver: freeOver,
    freeShippingLeft,
    total: Math.max(0, subtotal - couponDiscount + shipping),
    issues: [...new Set(issues)],
    blocked: buyable.some((l) => l.blocked),
    dest,
  };
}
