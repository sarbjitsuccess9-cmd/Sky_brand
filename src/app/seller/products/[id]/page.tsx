import { notFound } from "next/navigation";
import { ExternalLink, Trash2 } from "lucide-react";
import { formatINR } from "@/lib/format";
import { idSlug } from "@/lib/format";
import { getSeller } from "@/features/seller/identity";
import { getProfile } from "@/features/seller/queries";
import { getProduct, marketplaceCategories, TAX_RATES } from "@/features/seller/products/queries";
import { deleteProductAction } from "@/features/seller/products/actions";
import { ProductForm } from "@/features/seller/products/components/ProductForm";
import { RatesEditor, RegionEditor } from "@/features/seller/products/components/RegionRatesEditors";
import { LinkBtn, PageHeader, Stat } from "@/features/seller/ui/kit";
import { SubmitBtn } from "@/features/seller/ui/client";

export const metadata = { title: "Edit product" };

export default async function EditSellerProduct({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  const [{ id }, { created }] = await Promise.all([params, searchParams]);
  const seller = await getSeller();
  const pid = Number(id);
  if (!Number.isInteger(pid) || pid <= 0) notFound();
  const [p, categories, profile] = await Promise.all([getProduct(seller, pid), marketplaceCategories(), getProfile(seller)]);
  if (!p) notFound();
  const conversion = Number(p.total_views) > 0 ? (Number(p.sold) / Number(p.total_views)) * 100 : 0;

  return (
    <>
      <PageHeader
        eyebrow={created ? "Product created — it's live" : "Catalogue"}
        title={p.name}
        subtitle={`${p.sku} · ${p.category_name ?? "No category"}`}
        actions={
          <>
            <LinkBtn href={`/shop/p/${idSlug(p.id, p.name)}`} variant="phoenix" target="_blank">
              <ExternalLink className="size-4" /> View in shop
            </LinkBtn>
            <form action={deleteProductAction}>
              <input type="hidden" name="id" value={p.id} />
              <SubmitBtn variant="soft-danger" confirm="Delete this product? Buyers won't see it anymore.">
                <Trash2 className="size-4" /> Delete
              </SubmitBtn>
            </form>
          </>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Units sold" value={Number(p.sold)} hint="all time" />
        <Stat label="Revenue" value={formatINR(p.revenue)} hint="all time" tone="success" />
        <Stat label="Views" value={Number(p.total_views).toLocaleString("en-IN")} hint="product page" tone="info" />
        <Stat label="Conversion" value={`${conversion.toFixed(1)}%`} hint="views → units" tone="warning" />
      </div>
      <ProductForm
        initial={{ ...p, warranty: p.warranty ?? "" }}
        categories={categories}
        taxRates={TAX_RATES}
        sellerRole={seller.role}
        channel={p.channel}
      />
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <RegionEditor productId={p.id} initial={p.regions} />
        <RatesEditor
          productId={p.id}
          initial={p.rates}
          storeDefault={`${formatINR(profile.default_courier_charge)}${profile.free_shipping_over !== null ? ` · free over ${formatINR(profile.free_shipping_over)}` : ""}`}
          subtitle="A rule with no state or city becomes this product's default charge. City rules win over state rules."
        />
      </div>
    </>
  );
}
