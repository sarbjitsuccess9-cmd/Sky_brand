import { query } from "@/lib/db";
import { saveStoreSeoAction } from "../actions";

// Embed in Engine → Storefront:  <StorefrontSeoEditor ownerId={session.uid} websiteId={store.websiteId} />
// Server component; every query filters by ownerId. Fields feed the page <title>, description, social card and robots.
const cls = "w-full rounded-xl border border-line bg-white px-3 py-2 text-[14px] focus:border-brand focus:outline-none";

type Row = { meta_title: string | null; meta_description: string | null; keywords: string | null; og_image: string | null; noindex: number };

function Fields({ scope, refId, row, label }: { scope: "store" | "product"; refId: number; row?: Row; label: string }) {
  return (
    <form action={saveStoreSeoAction} className="grid gap-2 sm:grid-cols-2">
      <input type="hidden" name="scope" value={scope} /><input type="hidden" name="ref_id" value={refId} />
      <label className="text-[12px] font-semibold sm:col-span-2">Search title for {label}<input name="meta_title" maxLength={70} defaultValue={row?.meta_title ?? ""} className={cls} placeholder="Up to 60 characters works best" /></label>
      <label className="text-[12px] font-semibold sm:col-span-2">Search description<textarea name="meta_description" maxLength={170} rows={2} defaultValue={row?.meta_description ?? ""} className={cls} placeholder="One or two sentences customers will see in search results" /></label>
      <label className="text-[12px] font-semibold">Keywords (optional, comma list)<input name="keywords" maxLength={200} defaultValue={row?.keywords ?? ""} className={cls} /></label>
      <label className="text-[12px] font-semibold">Social share image URL<input name="og_image" maxLength={255} defaultValue={row?.og_image ?? ""} className={cls} placeholder="/uploads/…" /></label>
      <label className="flex items-center gap-2 text-[12px]"><input type="checkbox" name="noindex" defaultChecked={row?.noindex === 1} /> Hide from search engines</label>
      <div className="sm:text-right"><button className="h-9 rounded-full bg-brand px-4 text-[13px] font-semibold text-white">Save</button></div>
    </form>
  );
}

export async function StorefrontSeoEditor({ ownerId, websiteId }: { ownerId: number; websiteId: number }) {
  const [store, products] = await Promise.all([
    query<Row>("SELECT meta_title, meta_description, keywords, og_image, noindex FROM sky_seo_store WHERE scope = 'store' AND ref_id = ? AND owner_id = ?", [websiteId, ownerId]).catch(() => []),
    query<Row & { id: number; name: string }>(
      `SELECT p.id, p.name, s.meta_title, s.meta_description, s.keywords, s.og_image, COALESCE(s.noindex, 0) AS noindex FROM product_list p
       LEFT JOIN sky_seo_store s ON s.scope = 'product' AND s.ref_id = p.id AND s.owner_id = ? WHERE p.eb_vendor_id = ? AND p.status = 1 AND p.delete_flag = 0 ORDER BY p.id DESC LIMIT 40`, [ownerId, ownerId],
    ).catch(() => []),
  ]);
  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      <h3 className="font-display text-lg font-bold">How your store appears in search</h3>
      <p className="mb-3 text-[13px] text-muted">We write these for you from your brand details. Change them if you want to say it your way. We cannot promise a search ranking, but clear titles and descriptions help people choose your result.</p>
      <Fields scope="store" refId={websiteId} row={store[0]} label="your store" />
      <h4 className="mt-5 text-sm font-semibold">Products</h4>
      <div className="mt-2 space-y-2">
        {products.map((p) => <details key={p.id} className="rounded-xl border border-line p-3"><summary className="cursor-pointer text-[13px] font-medium">{p.name}{p.meta_title ? " ✓" : ""}</summary><div className="mt-3"><Fields scope="product" refId={p.id} row={p} label="this product" /></div></details>)}
      </div>
    </section>
  );
}
