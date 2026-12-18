import "server-only";
import { query } from "@/lib/db";
import { idSlug, toNumber } from "@/lib/format";
import { resolveImage } from "@/lib/media";
import { listProducts } from "@/features/catalog/queries";
import { absUrl, xmlEsc } from "./site";

// Google Merchant Center product feed (RSS 2.0 + g: namespace) — what makes products eligible for the Shopping tab and free product listings.
// Only public retail products that are live: no B2B / MLM-special / draft / sample items. Prices and stock are read from the DB at request time.
// Merchant Center → Products → Feeds → add "https://<site>/feeds/google-merchant.xml" (scheduled fetch). Shipping and tax are set in Merchant Center.
const strip = (s: string | null | undefined) => (s ?? "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const money = (n: number) => `${n.toFixed(2)} INR`;

export async function buildMerchantFeed(limit = 5000): Promise<{ xml: string; count: number }> {
  const items: string[] = [];
  for (let offset = 0; offset < limit; offset += 500) {
    const rows = await listProducts({ limit: 500, offset, sort: "popular" });
    if (!rows.length) break;
    const extra = await query<{ id: number; description: string | null; sku: string | null }>(`SELECT id, description, sku FROM product_list WHERE id IN (${rows.map(() => "?").join(",")})`, rows.map((r) => r.id));
    const by = new Map(extra.map((e) => [e.id, e]));
    for (const p of rows) {
      const price = toNumber(p.price);
      const reg = toNumber(p.reg_price);
      if (!(price > 0)) continue;
      if (p.billing && p.billing.cycle !== "one_time") continue; // subscriptions are not allowed in Shopping feeds
      const x = by.get(p.id);
      const title = strip(p.name).slice(0, 150);
      const desc = (strip(x?.description) || strip(p.headline) || title).slice(0, 4900);
      const stockN = Number.parseFloat(String(p.stock ?? ""));
      const inStock = Number.isNaN(stockN) ? true : stockN > 0;
      const sku = x?.sku && x.sku !== "0" ? x.sku.trim() : "";
      const sale = reg > price;
      const image = resolveImage(p.image_path);
      if (!title || !image) continue;
      items.push(
        `<item><g:id>${p.id}</g:id><title>${xmlEsc(title)}</title><description>${xmlEsc(desc)}</description>` +
          `<link>${xmlEsc(absUrl(`/shop/p/${idSlug(p.id, p.name)}`))}</link><g:image_link>${xmlEsc(absUrl(image))}</g:image_link>` +
          `<g:availability>${inStock ? "in_stock" : "out_of_stock"}</g:availability>` +
          `<g:price>${money(sale ? reg : price)}</g:price>${sale ? `<g:sale_price>${money(price)}</g:sale_price>` : ""}` +
          `<g:condition>new</g:condition>${p.seller_name ? `<g:brand>${xmlEsc(strip(p.seller_name).slice(0, 70))}</g:brand>` : ""}` +
          (sku ? `<g:mpn>${xmlEsc(sku.slice(0, 70))}</g:mpn>` : "<g:identifier_exists>no</g:identifier_exists>") +
          (p.category_name ? `<g:product_type>${xmlEsc(strip(p.category_name))}</g:product_type>` : "") +
          `</item>`,
      );
    }
    if (rows.length < 500) break;
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>Sky Brand</title><link>${xmlEsc(absUrl("/"))}</link><description>Sky Brand marketplace products</description>${items.join("")}</channel></rss>`;
  return { xml, count: items.length };
}
