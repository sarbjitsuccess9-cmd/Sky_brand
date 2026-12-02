// Product channels (sky_product_channels, db/migrations/050_product_channels.sql). Pure SQL fragments, no user input.
// Owner: catalog/shop. Read by the shop, checkout, Seller Hub, Engine and the MLM network.
export type Channel = "retail" | "b2b" | "mlm_special";
export type ChannelView = "retail_shop" | "b2b" | "mlm_shop" | "mlm_repurchase";

/** SQL expression giving a product's channel. Needs `p` = product_list and `pc` = LEFT JOIN sky_product_channels pc ON pc.product_id = p.id. */
export const CHANNEL_SQL = `COALESCE(pc.channel, IF(p.tags LIKE '%wholesale%' OR p.tags LIKE '%b2b%' OR p.tags LIKE '%private label%', 'b2b', 'retail'))`;
export const CHANNEL_JOIN = "LEFT JOIN sky_product_channels pc ON pc.product_id = p.id";

/** Where each channel shows up. */
export const VISIBLE_IN: Record<ChannelView, Channel[]> = {
  retail_shop: ["retail", "mlm_special"], // the normal marketplace (home, shop, categories, search)
  b2b: ["b2b"], // B2B & bulk (MOQ)
  mlm_shop: ["mlm_special"], // MLM kits/combos/products that pay commission
  mlm_repurchase: ["b2b"], // MLM members restocking in MOQ quantities
};

/** WHERE fragment for a view: right channel + seller-listed MLM products only once staff approved them. */
export function channelWhere(view: ChannelView): string {
  const list = VISIBLE_IN[view].map((c) => `'${c}'`).join(", ");
  return `(${CHANNEL_SQL} IN (${list}) AND (pc.product_id IS NULL OR pc.approved = 1))`;
}

/** Minimum order quantity for a product row selected with `pc.moq` and the channel. */
export const moqOf = (channel: Channel | string | null | undefined, moq: number | string | null | undefined) =>
  channel === "b2b" ? Math.max(1, Math.floor(Number(moq) || 1)) : 1;

// ── Who sells a product ────────────────────────────────────────────────────────────────
// sky          → Sky Brand / legacy catalogue (no owner columns)
// entrepreneur → product_list.eb_vendor_id (eb_vendor_list)
// vendor       → product_list.vendor_id    (vendor_list, B2B seller — Seller Hub)
// retailer     → product_list.b_vendor_id  (b_vendor_list, retail seller — Seller Hub)
export type SellerRole = "sky" | "entrepreneur" | "vendor" | "retailer";

/** Joins for seller names. Needs `p` = product_list. */
export const SELLER_JOINS = `LEFT JOIN eb_vendor_list e ON e.id = p.eb_vendor_id
  LEFT JOIN b_vendor_list bv ON bv.id = p.b_vendor_id
  LEFT JOIN vendor_list vv ON vv.id = p.vendor_id AND p.vendor_id > 0`;

/** SQL → seller role / id / display name (uses the SELLER_JOINS aliases). */
export const SELLER_ROLE_SQL = `CASE WHEN p.b_vendor_id IS NOT NULL THEN 'retailer' WHEN p.eb_vendor_id IS NOT NULL THEN 'entrepreneur' WHEN p.vendor_id > 0 AND vv.id IS NOT NULL THEN 'vendor' ELSE 'sky' END`;
export const SELLER_ID_SQL = `COALESCE(p.b_vendor_id, p.eb_vendor_id, IF(p.vendor_id > 0 AND vv.id IS NOT NULL, p.vendor_id, 0))`;
export const SELLER_NAME_SQL = `COALESCE(e.business_name, NULLIF(bv.company_name, ''), bv.name, NULLIF(vv.shop_name, ''), vv.shop_owner, 'Sky Brand Official')`;
/** Live check for the seller account (inactive entrepreneurs / retailers / deleted vendors hide their products). */
export const SELLER_LIVE_SQL = `(e.id IS NULL OR e.is_active = 1) AND (bv.id IS NULL OR COALESCE(bv.is_active, 1) = 1) AND (vv.id IS NULL OR (vv.delete_flag = 0 AND vv.status = 1))`;
