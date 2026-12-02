// Product channels (sky_product_channels, db/migrations/050_product_channels.sql). Pure SQL fragments, no user input.
export type Channel = "retail" | "b2b" | "mlm_special";

/** SQL expression giving a product's channel. Needs `p` = product_list and `pc` = LEFT JOIN sky_product_channels pc ON pc.product_id = p.id. */
export const CHANNEL_SQL = `COALESCE(pc.channel, IF(p.tags LIKE '%wholesale%' OR p.tags LIKE '%b2b%' OR p.tags LIKE '%private label%', 'b2b', 'retail'))`;
export const CHANNEL_JOIN = "LEFT JOIN sky_product_channels pc ON pc.product_id = p.id";

/** Where each channel shows up. */
export const VISIBLE_IN: Record<"retail_shop" | "b2b" | "mlm_shop" | "mlm_repurchase", Channel[]> = {
  retail_shop: ["retail", "mlm_special"], // the normal marketplace
  b2b: ["b2b"], // B2B & bulk (MOQ)
  mlm_shop: ["mlm_special"], // MLM kits/combos/products that pay commission
  mlm_repurchase: ["b2b"], // MLM members restocking in MOQ quantities
};
