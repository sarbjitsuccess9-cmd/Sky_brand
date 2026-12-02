import Link from "next/link";
import { Check, Flame, Package, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { idSlug } from "@/lib/format";
import type { Category } from "@/features/catalog/queries";
import { PRICE_BANDS, shopHref, type ShopParams } from "../params";

/** Filter sidebar (desktop) / sheet content (phones). Plain links + a GET form — works without JS. */
export function FilterPanel({ base, params, categories, activeCategoryId, lockCategory }: {
  base: string;
  params: ShopParams;
  categories: Category[];
  activeCategoryId?: number;
  lockCategory?: boolean;
}) {
  const hasFilters = Boolean(params.min || params.max || params.b2b || params.deals || (!lockCategory && params.cat) || params.q);
  return (
    <div className="space-y-7">
      {hasFilters && (
        <Link href={lockCategory ? base : "/shop"} className="inline-flex items-center gap-1.5 rounded-full bg-mist px-3 py-1.5 text-[12px] font-semibold text-ink hover:bg-mist-2">
          <X className="size-3.5" /> Clear all filters
        </Link>
      )}

      <section>
        <h3 className="eyebrow mb-3 text-muted">Category</h3>
        <ul className="space-y-0.5">
          {!lockCategory && (
            <li>
              <Link href={shopHref(base, params, { cat: undefined })} className={cn("flex items-center justify-between rounded-xl px-2.5 py-2 text-[13px] transition hover:bg-mist", !activeCategoryId && "bg-brand-50 font-semibold text-brand-700")}>
                All categories
              </Link>
            </li>
          )}
          {categories.map((c) => {
            const on = c.id === activeCategoryId;
            const href = lockCategory ? `/shop/category/${idSlug(c.id, c.name)}` : shopHref(base, params, { cat: on ? undefined : c.id });
            return (
              <li key={c.id}>
                <Link href={href} className={cn("group flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition hover:bg-mist", on && "bg-brand-50 font-semibold text-brand-700")}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.image ?? ""} alt="" className="size-7 rounded-lg object-cover" loading="lazy" />
                  <span className="flex-1 truncate">{c.name}</span>
                  <span className="text-[11px] text-faint">{c.product_count}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h3 className="eyebrow mb-3 text-muted">Price</h3>
        <ul className="space-y-1">
          {PRICE_BANDS.map((b) => {
            const on = String(b.min ?? "") === (params.min ?? "") && String(b.max ?? "") === (params.max ?? "");
            return (
              <li key={b.label}>
                <Link
                  href={shopHref(base, params, on ? { min: undefined, max: undefined } : { min: b.min, max: b.max })}
                  className={cn("flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition hover:bg-mist", on && "font-semibold text-brand-700")}
                >
                  <span className={cn("grid size-4 place-items-center rounded-md border", on ? "border-brand bg-brand text-white" : "border-line")}>{on && <Check className="size-3" />}</span>
                  {b.label}
                </Link>
              </li>
            );
          })}
        </ul>
        <form action={base} className="mt-3 flex items-center gap-2">
          {Object.entries(params).map(([k, v]) => (k !== "min" && k !== "max" && k !== "page" && v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
          <input name="min" inputMode="numeric" defaultValue={params.min} placeholder="Min ₹" aria-label="Minimum price" className="h-9 w-full rounded-lg border border-line px-2.5 text-[13px] outline-none focus:border-brand" />
          <span className="text-faint">–</span>
          <input name="max" inputMode="numeric" defaultValue={params.max} placeholder="Max ₹" aria-label="Maximum price" className="h-9 w-full rounded-lg border border-line px-2.5 text-[13px] outline-none focus:border-brand" />
          <button className="h-9 shrink-0 rounded-lg bg-ink px-3 text-[12px] font-semibold text-white hover:bg-brand">Go</button>
        </form>
      </section>

      <section>
        <h3 className="eyebrow mb-3 text-muted">Shop by</h3>
        <div className="flex flex-wrap gap-2">
          <Toggle href={shopHref(base, params, { deals: params.deals === "1" ? undefined : "1" })} on={params.deals === "1"} icon={<Flame className="size-3.5" />}>
            On sale
          </Toggle>
          <Toggle href={shopHref(base, params, { b2b: params.b2b === "1" ? undefined : "1" })} on={params.b2b === "1"} icon={<Package className="size-3.5" />}>
            B2B & bulk
          </Toggle>
        </div>
      </section>

      <Link href="/start" className="group relative block overflow-hidden rounded-2xl bg-night p-4 text-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/media/banners/banner-private-label.jpg" alt="" className="absolute inset-0 size-full object-cover opacity-40 transition duration-700 group-hover:scale-110" loading="lazy" />
        <div className="relative">
          <p className="eyebrow text-glow">Sell here</p>
          <p className="mt-1 font-display text-lg font-bold leading-tight">Put your own product on this shelf</p>
          <p className="mt-2 text-[12px] text-white/70">2 months free · storefront in minutes →</p>
        </div>
      </Link>
    </div>
  );
}

function Toggle({ href, on, icon, children }: { href: string; on: boolean; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold ring-1 transition", on ? "bg-ink text-white ring-ink" : "bg-white text-ink ring-line hover:ring-ink/40")}>
      {icon} {children}
    </Link>
  );
}
