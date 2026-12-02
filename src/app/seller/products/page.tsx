import Link from "next/link";
import { Eye, Package, Plus, Search } from "lucide-react";
import { formatINR, toNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getSeller } from "@/features/seller/identity";
import { getProfile } from "@/features/seller/queries";
import { listProducts, productCounts } from "@/features/seller/products/queries";
import { Badge, Card, EmptyState, LinkBtn, PageHeader, Table, Thumb } from "@/features/seller/ui/kit";
import { LiveSwitch } from "@/features/seller/products/components/LiveSwitch";

export const metadata = { title: "Products" };

export default async function SellerProducts({ searchParams }: { searchParams: Promise<{ q?: string; filter?: string; deleted?: string }> }) {
  const { q = "", filter = "all", deleted } = await searchParams;
  const seller = await getSeller();
  const { low_stock_threshold: threshold } = await getProfile(seller);
  const [products, counts] = await Promise.all([listProducts(seller, { q, filter, threshold }), productCounts(seller, threshold)]);
  const tabs = [
    { key: "all", label: "All", n: counts.all },
    { key: "live", label: "Live", n: counts.live },
    { key: "hidden", label: "Hidden", n: counts.hidden },
    { key: "low", label: "Low stock", n: counts.low },
    { key: "out", label: "Out of stock", n: counts.out },
  ];
  const href = (f: string) => `/seller/products?${new URLSearchParams({ ...(q ? { q } : {}), filter: f })}`;

  return (
    <>
      <PageHeader
        eyebrow="Catalogue"
        title="Products"
        subtitle={deleted ? "Product removed. It no longer shows in the marketplace." : "Everything you sell — price, stock and how each one is doing."}
        actions={
          <LinkBtn href="/seller/products/new">
            <Plus className="size-4" /> Add product
          </LinkBtn>
        }
      />
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav className="flex flex-wrap gap-1.5" aria-label="Filter products">
            {tabs.map((t) => (
              <Link key={t.key} href={href(t.key)} className={cn("ph-btn ph-btn-sm", filter === t.key ? "ph-btn-primary" : "ph-btn-phoenix")}>
                {t.label} <span className="opacity-70">{t.n}</span>
              </Link>
            ))}
          </nav>
          <form className="relative w-full sm:w-72">
            <input type="hidden" name="filter" value={filter} />
            <Search className="ph-faint pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2" />
            <input name="q" defaultValue={q} className="ph-input !pl-9" placeholder="Search name, SKU or tag" aria-label="Search products" />
          </form>
        </div>

        {products.length === 0 ? (
          <EmptyState
            icon={<Package className="size-6" />}
            title={q || filter !== "all" ? "Nothing matches" : "No products yet"}
            body={q || filter !== "all" ? "Try another search or filter." : "Add your first product — photos, price and stock."}
            action={<LinkBtn href="/seller/products/new"><Plus className="size-4" /> Add product</LinkBtn>}
          />
        ) : (
          <Table className="mt-4">
            <thead>
              <tr>
                <th>Product</th>
                <th>Price</th>
                <th>Stock</th>
                <th className="hidden lg:table-cell">Sold · revenue</th>
                <th className="hidden md:table-cell">Views</th>
                <th>Live</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const stock = Math.round(toNumber(p.stock));
                return (
                  <tr key={p.id}>
                    <td>
                      <Link href={`/seller/products/${p.id}`} className="flex items-center gap-3">
                        <Thumb src={p.image_path} size={48} alt="" />
                        <span className="min-w-0">
                          <span className="ph-strong block max-w-[18rem] truncate font-extrabold hover:underline">{p.name}</span>
                          <span className="ph-muted block text-[12px]">
                            {p.category_name ?? "No category"} · {p.sku}
                            {Number(p.regions) > 0 && " · regional"}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td>
                      <span className="ph-strong block font-extrabold tabular-nums">{formatINR(p.price)}</span>
                      {toNumber(p.reg_price) > toNumber(p.price) && <span className="ph-faint block text-[11.5px] line-through">{formatINR(p.reg_price)}</span>}
                    </td>
                    <td>
                      {stock <= 0 ? <Badge tone="danger">Out</Badge> : stock < threshold ? <Badge tone="warning">{stock} left</Badge> : <span className="ph-strong font-bold tabular-nums">{stock}</span>}
                    </td>
                    <td className="hidden lg:table-cell">
                      <span className="ph-strong font-bold tabular-nums">{Number(p.sold)}</span>
                      <span className="ph-muted"> · {formatINR(p.revenue)}</span>
                    </td>
                    <td className="hidden md:table-cell">
                      <span className="ph-muted inline-flex items-center gap-1 tabular-nums">
                        <Eye className="size-3.5" /> {Number(p.total_views).toLocaleString("en-IN")}
                      </span>
                    </td>
                    <td>
                      <LiveSwitch id={p.id} live={Number(p.status) === 1} name={p.name} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
