import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/features/admin/access";
import { sampleStats, listSampleStores } from "@/features/business/samples";
import { deleteAllSamplesAction, setSamplesVisibleAction } from "@/features/business/actions";
import { Box, Btn, F, inputCls } from "@/features/seo/components/AdminBits";

export const metadata: Metadata = { title: "Sample content" };

// Admin → SEO & content → Sample content: the switch that hides or deletes every labelled sample brand and product.
export default async function SampleContentPage() {
  await requirePermission("settings", "view");
  const [st, stores] = await Promise.all([sampleStats(), listSampleStores({ limit: 50 })]);
  return (
    <>
      <Box title="Sample brands and products">
        <p className="max-w-3xl text-[14px] text-muted">
          {st.brands} sample brands with {st.products} browse-only products show visitors what a Sky storefront looks like. They carry a <b>Sample</b> label, cannot be added to a cart, have no reviews or orders,
          and are never listed in the shop, search, ranking, sitemap or structured data. Switch them off or remove them once you have enough real brands.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className={`rounded-full px-3 py-1 text-[12px] font-bold ${st.visible ? "bg-ok/10 text-ok" : "bg-warn/10 text-warn"}`}>{st.visible ? "Visible to visitors" : "Hidden from visitors"}</span>
          <form action={setSamplesVisibleAction}>
            <input type="hidden" name="visible" value={st.visible ? "0" : "1"} />
            <Btn tone="dark">{st.visible ? "Hide all sample content" : "Show sample content"}</Btn>
          </form>
        </div>
        <p className="mt-2 text-[12px] text-muted">Hiding is reversible and takes effect within seconds (cached pages refresh on their own timer, at most a few minutes).</p>
      </Box>
      <Box title="Delete all sample content">
        <p className="text-[14px] text-muted">Permanently removes every sample brand, storefront and product. Real brands and products are never touched. This cannot be undone (re-running the seed restores them).</p>
        <form action={deleteAllSamplesAction} className="mt-3 flex flex-wrap items-end gap-2">
          <F label="Type DELETE SAMPLES to confirm"><input name="confirm" className={inputCls} autoComplete="off" placeholder="DELETE SAMPLES" /></F>
          <Btn tone="line">Delete permanently</Btn>
        </form>
      </Box>
      <Box title={`${stores.length} sample storefronts`}>
        {stores.length === 0 ? <p className="text-[13px] text-muted">None showing{st.visible ? " (no sample rows in this database)" : " (switched off)"}.</p> : (
          <ul className="grid gap-2 text-[14px] sm:grid-cols-2">
            {stores.map((s) => <li key={s.slug}><Link className="text-brand hover:underline" href={`/store/${s.slug}`} target="_blank">{s.name}</Link> <span className="text-[12px] text-muted">· {s.city} · {s.products} products</span></li>)}
          </ul>
        )}
      </Box>
    </>
  );
}
