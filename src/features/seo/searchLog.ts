import "server-only";
import { exec } from "@/lib/db";
import { countProducts } from "@/features/catalog/queries";
import { toFilters, type ShopParams } from "@/features/shop/params";

/** Record an on-site search (query text only, no user id). Zero-result queries become "questions to answer" in the daily job. */
export async function logShopSearch(sp: ShopParams): Promise<void> {
  const q = sp.q?.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 120);
  if (!q || q.length < 3 || (sp.page && sp.page !== "1")) return;
  try {
    const n = await countProducts(toFilters(sp));
    await exec("INSERT INTO sky_search_log (q, results, source) VALUES (?, ?, 'shop')", [q, n]);
  } catch { /* logging must never break search */ }
}
