import Link from "next/link";
import { ExternalLink, Package } from "lucide-react";
import { listAdminProducts, listCategoryOptions, pageOf, PAGE_SIZE } from "@/features/admin/queries";
import { PageHeader, Pager, Table, Thumb, filterInput, td, th } from "@/features/admin/components/AdminUI";
import { AutoSubmitSelect } from "@/features/admin/components/ActionForm";
import { NewProductButton, ProductDelete, ProductFlags, ProductQuickEdit } from "@/features/admin/components/ProductControls";
import { EmptyState } from "@/components/ui/Bits";
import { discountPercent, formatINR, idSlug, toNumber } from "@/lib/format";

export const metadata = { title: "Products" };

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const page = pageOf(sp.page);
  const [{ rows, total }, categories] = await Promise.all([
    listAdminProducts({ q: sp.q, category: Number(sp.category) || undefined, source: sp.source, status: sp.status, flag: sp.flag, page }),
    listCategoryOptions(),
  ]);

  return (
    <div>
      <PageHeader title="Products" description={`${total.toLocaleString("en-IN")} products across Sky house stock and entrepreneur stores`} actions={<NewProductButton categories={categories} />} />

      <form className="mb-3 flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Name, SKU, tag, seller…" className={`${filterInput} w-full sm:w-64`} />
        <AutoSubmitSelect name="category" defaultValue={sp.category ?? ""} aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </AutoSubmitSelect>
        <AutoSubmitSelect name="source" defaultValue={sp.source ?? ""} aria-label="Seller">
          <option value="">All sellers</option>
          <option value="house">Sky Brand Official</option>
          <option value="entrepreneur">Entrepreneur stores</option>
        </AutoSubmitSelect>
        <AutoSubmitSelect name="status" defaultValue={sp.status ?? ""} aria-label="Visibility">
          <option value="">Live & hidden</option>
          <option value="live">Live</option>
          <option value="hidden">Hidden</option>
        </AutoSubmitSelect>
        <AutoSubmitSelect name="flag" defaultValue={sp.flag ?? ""} aria-label="Placement">
          <option value="">Any placement</option>
          <option value="is_featured">Featured</option>
          <option value="is_trending">Trending</option>
          <option value="is_spotlight">Spotlight</option>
        </AutoSubmitSelect>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Filter</button>
        {(sp.q || sp.category || sp.source || sp.status || sp.flag) && (
          <Link href="/admin/products" className="text-[13px] font-medium text-muted hover:text-ink">
            Clear
          </Link>
        )}
      </form>

      {rows.length === 0 ? (
        <EmptyState icon={<Package className="size-5" />} title="No products match" body="Change the filters or add a house product." />
      ) : (
        <Table
          head={
            <>
              <th className={th}>Product</th>
              <th className={th}>Seller</th>
              <th className={`${th} text-right`}>Price</th>
              <th className={`${th} text-right`}>Stock</th>
              <th className={th}>Placement</th>
              <th className={th} />
            </>
          }
        >
          {rows.map((p) => {
            const off = discountPercent(p.price, p.reg_price);
            const low = toNumber(p.stock) < 10;
            return (
              <tr key={p.id} className="hover:bg-mist/50">
                <td className={td}>
                  <div className="flex items-center gap-3">
                    <Thumb src={p.image_path} className="size-12 rounded-xl" />
                    <div className="min-w-0">
                      <p className="max-w-[280px] truncate font-semibold">{p.name}</p>
                      <p className="text-[12px] text-muted">
                        #{p.id} · {p.sku} · {p.category_name ?? "Uncategorised"} · {p.total_views.toLocaleString("en-IN")} views
                      </p>
                    </div>
                  </div>
                </td>
                <td className={td}>
                  {p.eb_vendor_id ? (
                    <Link href={`/admin/entrepreneurs/${p.eb_vendor_id}`} className="font-medium hover:text-brand">
                      {p.seller_name}
                    </Link>
                  ) : (
                    <span className="font-medium text-brand">{p.seller_name}</span>
                  )}
                </td>
                <td className={`${td} text-right`}>
                  <p className="font-semibold tabular-nums">{formatINR(p.price)}</p>
                  {off > 0 && (
                    <p className="text-[11px] text-muted">
                      <span className="line-through">{formatINR(p.reg_price)}</span> · <span className="text-ok">{off}% off</span>
                    </p>
                  )}
                  <ProductQuickEdit id={p.id} price={p.price} regPrice={p.reg_price} stock={p.stock} />
                </td>
                <td className={`${td} text-right tabular-nums ${low ? "font-semibold text-sale" : ""}`}>{p.stock}</td>
                <td className={td}>
                  <ProductFlags id={p.id} status={p.status} featured={p.is_featured} trending={p.is_trending} spotlight={p.is_spotlight} />
                </td>
                <td className={`${td} whitespace-nowrap text-right`}>
                  <div className="flex items-center justify-end gap-1">
                    <Link href={`/shop/p/${idSlug(p.id, p.name)}`} target="_blank" className="grid size-8 place-items-center rounded-full text-muted hover:bg-mist hover:text-ink" aria-label="View on site">
                      <ExternalLink className="size-4" />
                    </Link>
                    <ProductDelete id={p.id} />
                  </div>
                </td>
              </tr>
            );
          })}
        </Table>
      )}
      <Pager page={page} total={total} pageSize={PAGE_SIZE} basePath="/admin/products" params={sp} />
    </div>
  );
}
