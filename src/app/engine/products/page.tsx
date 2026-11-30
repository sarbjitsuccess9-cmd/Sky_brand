import Link from "next/link";
import { AlertTriangle, Eye, Package, Pencil, Plus, Search } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader, Panel, td, th } from "@/features/engine/shared/ui";
import { listMyProducts, productCounts } from "@/features/engine/products/queries";
import { toggleProductAction } from "@/features/engine/products/actions";
import { Switch } from "@/features/engine/products/ProductForm";
import { ButtonLink } from "@/components/ui/Button";
import { Badge, EmptyState, Img } from "@/components/ui/Bits";
import { discountPercent, formatCompact, formatINR, toNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Products" };

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { me } = await getEngine();
  const filter = ["live", "hidden", "low"].includes(sp.filter ?? "") ? sp.filter : "all";
  const [products, counts] = await Promise.all([listMyProducts(me.id, { q: sp.q, filter }), productCounts(me.id)]);
  const tabs = [
    { v: "all", label: "All", n: counts.all },
    { v: "live", label: "Live", n: counts.live },
    { v: "hidden", label: "Hidden", n: counts.hidden },
    { v: "low", label: "Low stock", n: counts.low },
  ];
  const qs = (v: string) => `/engine/products?${new URLSearchParams({ ...(v !== "all" ? { filter: v } : {}), ...(sp.q ? { q: sp.q } : {}) })}`;

  return (
    <>
      <PageHeader
        eyebrow="Build · Products"
        title="Products"
        description="Everything you sell — on your storefront and in the Sky marketplace."
        actions={
          <>
            <ButtonLink href="/engine/pricing" variant="outline">Bulk pricing</ButtonLink>
            <ButtonLink href="/engine/products/new" arrow>
              <Plus className="size-4" /> Add product
            </ButtonLink>
          </>
        }
      />
      {sp.deleted && <p className="mb-4 rounded-xl bg-ok/10 px-4 py-3 text-sm text-ok">Product removed from your catalogue.</p>}
      <Panel bodyClass="p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
            {tabs.map((t) => (
              <Link
                key={t.v}
                href={qs(t.v)}
                className={cn("flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition", filter === t.v ? "bg-ink text-white" : "bg-mist text-muted hover:text-ink")}
              >
                {t.label} <span className={cn("rounded-full px-1.5 text-[11px]", filter === t.v ? "bg-white/20" : "bg-white")}>{t.n}</span>
              </Link>
            ))}
          </div>
          <form className="flex h-10 w-full items-center gap-2 rounded-full border border-line bg-mist px-3.5 sm:w-72">
            {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
            <Search className="size-4 text-faint" />
            <input name="q" defaultValue={sp.q} placeholder="Search name, SKU, tag" className="h-full flex-1 bg-transparent text-sm outline-none" />
          </form>
        </div>

        {products.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<Package className="size-5" />}
              title={sp.q || filter !== "all" ? "Nothing matches that" : "Add your first product"}
              body={sp.q || filter !== "all" ? "Try another search or filter." : "A photo, a name and a price — that's all it takes to start selling."}
              action={<ButtonLink href="/engine/products/new" arrow>Add product</ButtonLink>}
            />
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto px-5 md:block">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-line">
                    <th className={th}>Product</th>
                    <th className={th}>Price</th>
                    <th className={th}>Stock</th>
                    <th className={th}>Sold</th>
                    <th className={th}>Views</th>
                    <th className={th}>Live</th>
                    <th className={th} />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {products.map((p) => {
                    const stock = toNumber(p.stock);
                    const off = discountPercent(p.price, p.reg_price);
                    return (
                      <tr key={p.id} className="group transition hover:bg-mist/50">
                        <td className={cn(td, "max-w-[360px]")}>
                          <Link href={`/engine/products/${p.id}`} className="flex items-center gap-3">
                            <Img src={p.image_path} alt="" className="size-12 shrink-0 rounded-xl bg-mist" />
                            <span className="min-w-0">
                              <span className="block truncate font-semibold group-hover:text-brand">{p.name}</span>
                              <span className="block truncate text-[12px] text-faint">{p.category_name ?? "No category"} · {p.sku}</span>
                            </span>
                          </Link>
                        </td>
                        <td className={td}>
                          <span className="font-semibold tabular-nums">{formatINR(p.price)}</span>
                          {off > 0 && <span className="ml-1.5 text-[12px] text-ok">-{off}%</span>}
                        </td>
                        <td className={td}>
                          {stock < 10 ? (
                            <Badge tone={stock === 0 ? "sale" : "warn"}>
                              <AlertTriangle className="size-3" /> {stock}
                            </Badge>
                          ) : (
                            <span className="tabular-nums">{stock}</span>
                          )}
                        </td>
                        <td className={cn(td, "tabular-nums")}>{p.sold}</td>
                        <td className={cn(td, "tabular-nums text-muted")}>{formatCompact(p.total_views)}</td>
                        <td className={td}>
                          <form action={toggleProductAction}>
                            <input type="hidden" name="id" value={p.id} />
                            <input type="hidden" name="status" value={p.status ? "0" : "1"} />
                            <button aria-label={p.status ? "Hide product" : "Make product live"} title={p.status ? "Live — click to hide" : "Hidden — click to go live"}>
                              <Switch on={p.status === 1} />
                            </button>
                          </form>
                        </td>
                        <td className={cn(td, "text-right")}>
                          <Link href={`/engine/products/${p.id}`} className="inline-grid size-9 place-items-center rounded-full text-muted transition hover:bg-white hover:text-brand hover:shadow-card" aria-label={`Edit ${p.name}`}>
                            <Pencil className="size-4" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {/* Phone cards */}
            <ul className="divide-y divide-line md:hidden">
              {products.map((p) => (
                <li key={p.id} className="flex items-center gap-3 p-4">
                  <Link href={`/engine/products/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <Img src={p.image_path} alt="" className="size-14 shrink-0 rounded-xl bg-mist" />
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-semibold">{p.name}</span>
                      <span className="block text-[13px] font-semibold tabular-nums">{formatINR(p.price)}</span>
                      <span className="flex items-center gap-2 text-[12px] text-faint">
                        {toNumber(p.stock)} in stock · <Eye className="size-3" /> {formatCompact(p.total_views)}
                      </span>
                    </span>
                  </Link>
                  <form action={toggleProductAction}>
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="status" value={p.status ? "0" : "1"} />
                    <button aria-label={p.status ? "Hide product" : "Make product live"}>
                      <Switch on={p.status === 1} />
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>
    </>
  );
}
