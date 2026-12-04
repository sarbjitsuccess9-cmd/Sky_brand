import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Trash2 } from "lucide-react";
import { getEngine, myCategories } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { getProductBilling } from "@/features/sales/billing";
import { ProductForm } from "@/features/engine/products/ProductForm";
import { getMyProduct, TAX_RATES } from "@/features/engine/products/queries";
import { deleteProductAction } from "@/features/engine/products/actions";
import { Badge } from "@/components/ui/Bits";
import { idSlug } from "@/lib/format";

export const metadata = { title: "Edit product" };

export default async function EditProductPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { me } = await getEngine();
  const [p, categories, billing] = await Promise.all([getMyProduct(me.id, Number(id)), myCategories(me.id), getProductBilling(Number(id))]);
  if (!p) notFound();
  return (
    <>
      <PageHeader
        eyebrow="Build · Products"
        title={p.name}
        description={`${p.sku} · ${p.sold} sold · ${p.total_views.toLocaleString("en-IN")} views`}
        actions={
          <>
            {p.status ? <Badge tone="ok">Live</Badge> : <Badge tone="muted">Hidden</Badge>}
            <Link href={`/shop/p/${idSlug(p.id, p.name)}`} target="_blank" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-3.5 text-[13px] font-semibold hover:border-ink">
              <ExternalLink className="size-3.5" /> View
            </Link>
            <form action={deleteProductAction}>
              <input type="hidden" name="id" value={p.id} />
              <button className="inline-flex h-9 items-center gap-1.5 rounded-full border border-sale/30 px-3.5 text-[13px] font-semibold text-sale hover:bg-sale/5">
                <Trash2 className="size-3.5" /> Remove
              </button>
            </form>
          </>
        }
      />
      {sp.created && <p className="mb-4 rounded-xl bg-ok/10 px-4 py-3 text-sm font-medium text-ok">Product published. It&apos;s live on your storefront now.</p>}
      <ProductForm
        billing={billing}
        categories={categories}
        taxRates={TAX_RATES}
        initial={{
          id: p.id,
          name: p.name,
          headline: p.headline,
          category_id: p.category_id,
          price: p.price,
          reg_price: p.reg_price,
          stock: p.stock,
          pack_name: p.pack_name,
          pack_info: p.pack_info,
          tags: p.tags,
          description: p.description,
          warranty: p.warranty,
          tax: p.tax,
          sku: p.sku,
          status: p.status,
          images: p.images,
          channel: p.channel,
          moq: p.moq,
        }}
      />
    </>
  );
}
