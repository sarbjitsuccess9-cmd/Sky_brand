import Link from "next/link";
import { ChevronLeft, ChevronRight, SearchX } from "lucide-react";
import { Suspense } from "react";
import { countProducts, listCategories, listProducts, type ProductFilters } from "@/features/catalog/queries";
import { ProductCard } from "@/features/catalog/components/ProductCard";
import { Promoted } from "@/features/visibility/components/Promoted";
import { EmptyState } from "@/components/ui/Bits";
import { ButtonLink } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { idSlug } from "@/lib/format";
import { FilterPanel } from "./FilterPanel";
import { ShopToolbar } from "./ShopToolbar";
import { PAGE_SIZE, shopHref, toFilters, type ShopParams } from "../params";

/** The full listing (sidebar + toolbar + grid + pagination) shared by /shop, categories and deals. */
export async function ShopListing({ base, params, fixed = {}, lockCategory }: { base: string; params: ShopParams; fixed?: Partial<ProductFilters>; lockCategory?: boolean }) {
  const filters = toFilters(params, fixed);
  const [products, total, categories] = await Promise.all([listProducts(filters), countProducts(filters), listCategories()]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const activeCount = [params.min || params.max, params.b2b, params.deals, !lockCategory && params.cat].filter(Boolean).length;
  const panel = <FilterPanel base={base} params={params} categories={categories} activeCategoryId={filters.categoryId} lockCategory={lockCategory} />;

  return (
    <div className="grid gap-8 lg:grid-cols-[250px_1fr]">
      <aside className="hidden lg:block">
        <div className="sticky top-[184px] max-h-[calc(100vh-200px)] overflow-y-auto pr-2 no-scrollbar">{panel}</div>
      </aside>
      <div className="min-w-0">
        <Suspense>
          <ShopToolbar total={total} filters={panel} activeCount={activeCount} />
        </Suspense>
        {products.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4 2xl:grid-cols-5">
            {products.map((p) => (
              <Promoted key={p.id} label={p.promo?.label} highlightId={p.promo?.hid}>
                <ProductCard p={p} />
              </Promoted>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<SearchX className="size-6" />}
            title={params.q ? `Nothing found for “${params.q}”` : "No products match these filters"}
            body="Try a broader search, remove a filter, or explore today's deals."
            action={<ButtonLink href="/shop/deals" arrow>See today&apos;s deals</ButtonLink>}
          />
        )}
        {pages > 1 && <Pagination base={base} params={params} page={filters.page} pages={pages} />}
      </div>
    </div>
  );
}

function Pagination({ base, params, page, pages }: { base: string; params: ShopParams; page: number; pages: number }) {
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);
  const cls = "grid size-10 place-items-center rounded-full text-sm font-semibold transition";
  return (
    <nav className="mt-10 flex items-center justify-center gap-1.5" aria-label="Pagination">
      <Link aria-label="Previous page" href={shopHref(base, params, { page: Math.max(1, page - 1) })} className={cn(cls, "border border-line hover:border-ink", page === 1 && "pointer-events-none opacity-40")}>
        <ChevronLeft className="size-4" />
      </Link>
      {nums.map((n, i) => (
        <span key={n} className="flex items-center gap-1.5">
          {i > 0 && n - nums[i - 1]! > 1 && <span className="px-1 text-faint">…</span>}
          <Link href={shopHref(base, params, { page: n })} aria-current={n === page ? "page" : undefined} className={cn(cls, n === page ? "bg-ink text-white" : "hover:bg-mist")}>
            {n}
          </Link>
        </span>
      ))}
      <Link aria-label="Next page" href={shopHref(base, params, { page: Math.min(pages, page + 1) })} className={cn(cls, "border border-line hover:border-ink", page === pages && "pointer-events-none opacity-40")}>
        <ChevronRight className="size-4" />
      </Link>
    </nav>
  );
}

/** Horizontal strip of category tiles with photos. */
export async function CategoryStrip({ activeId }: { activeId?: number }) {
  const categories = await listCategories();
  return (
    <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
      {categories.map((c) => (
        <Link
          key={c.id}
          href={`/shop/category/${idSlug(c.id, c.name)}`}
          className={cn("group flex w-[92px] shrink-0 flex-col items-center gap-2 text-center sm:w-[104px]", c.id === activeId && "[&_span]:text-brand")}
        >
          <div className={cn("relative aspect-square w-full overflow-hidden rounded-2xl bg-mist ring-2 ring-transparent transition", c.id === activeId ? "ring-brand" : "group-hover:ring-ink/10")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.image ?? ""} alt="" className="size-full object-cover transition duration-500 group-hover:scale-110" loading="lazy" />
          </div>
          <span className="line-clamp-2 text-[12px] font-semibold leading-tight text-ink">{c.name}</span>
        </Link>
      ))}
    </div>
  );
}
