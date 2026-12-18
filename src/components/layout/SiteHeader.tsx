import Link from "next/link";
import { Flame, GraduationCap, Headphones, Package, Rocket, Search, Store, Truck } from "lucide-react";
import { listCategories } from "@/features/catalog/queries";
import { getAppConfig } from "@/features/appConfig/queries";
import { AnnouncementBar } from "@/features/appConfig/components/AnnouncementBar";
import { OccasionLogo } from "./OccasionLogo";
import { AccountMenu, CartIcons, MegaMenu, MobileMenu, MobileSearch, ScopeLoaderHost, ScopeToggle } from "./HeaderClient";
import { HeaderBell } from "./SessionIsland";

// `key` = data-nav: the intent CSS (src/features/intent/config.ts) lifts the links that matter to this visitor. No server-side personalisation.
const NAV = [
  { href: "/shop", label: "Products", key: "products" },
  { href: "/business", label: "Start any business", key: "business" },
  { href: "/ideas", label: "Ideas", key: "ideas" },
  { href: "/services", label: "Services", key: "services" },
  { href: "/experts", label: "Experts", key: "experts" },
  { href: "/pricing", label: "Plans", key: "plans" },
  { href: "/learn", label: "Degrees & Courses", hot: true, key: "learn" },
  { href: "/webinars", label: "Webinars", key: "webinars" },
  { href: "/stores", label: "Stores", key: "stores" },
  { href: "/mlm", label: "MLM", key: "mlm" },
  { href: "/shop?b2b=1", label: "B2B & Bulk", key: "b2b" },
];

export async function SiteHeader() {
  // Cached/shared page: nothing here may depend on who is looking — the member view (account menu, bell) is filled in by the browser (SessionIsland).
  const [categories, config] = await Promise.all([listCategories(), getAppConfig()]);
  return (
    <header className="sticky top-0 z-40 pt-safe">
      <ScopeLoaderHost />
      <AnnouncementBar a={config.announcement} />
      {/* Utility strip */}
      <div className="hidden bg-night text-white/75 md:block">
        <div className="wrap flex h-9 items-center justify-between text-[12px]">
          <p className="flex items-center gap-2">
            <Truck className="size-3.5 text-glow" /> Free delivery over ₹999 · Same-day in 48 cities ·
            <span className="text-white">2 months free</span> on Ignite, our most chosen plan
          </p>
          <nav className="flex items-center gap-5">
            <Link href="/track" className="flex items-center gap-1.5 hover:text-white"><Package className="size-3.5" /> Track order</Link>
            <Link href="/signup?as=retailer" className="flex items-center gap-1.5 hover:text-white"><Store className="size-3.5" /> Become a seller</Link>
            <Link href="/support" className="flex items-center gap-1.5 hover:text-white"><Headphones className="size-3.5" /> {config.support.phone ? config.support.phone : "24/7 help"}</Link>
            <span className="text-white/40">|</span>
            <span>₹ INR · English</span>
          </nav>
        </div>
      </div>

      {/* Main bar */}
      <div className="relative border-b border-line bg-white/90 backdrop-blur-xl">
        <div className="wrap flex h-16 items-center gap-2 sm:gap-3 lg:h-[72px] lg:gap-6">
          <MobileMenu categories={categories} />
          {/* Narrow phones (under 400px): the round mark instead of the full wordmark, so menu, switch, search and cart all fit on one row. */}
          <OccasionLogo className="max-[399px]:hidden" />
          <OccasionLogo compact className="hidden max-[399px]:flex" />
          <form action="/shop" {...({ toolname: "search_products", tooldescription: "Search Sky Brand products and services by keyword." } as Record<string, string>)} className="hidden h-12 flex-1 items-center rounded-full border border-line bg-mist pl-2 transition focus-within:border-brand focus-within:bg-white focus-within:ring-4 focus-within:ring-brand/10 lg:flex">
            <select name="cat" aria-label="Category" className="h-9 max-w-40 rounded-full bg-white px-3 text-[13px] font-medium text-ink shadow-card outline-none">
              <option value="">All</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input name="q" {...({ toolparamdescription: "Words to search for, e.g. solar kit or cotton fabric" } as Record<string, string>)} placeholder="Search products, services, business ideas…" className="h-full flex-1 bg-transparent px-4 text-[15px] outline-none placeholder:text-faint" />
            <button className="mr-1.5 grid size-9 place-items-center rounded-full bg-brand text-white transition hover:bg-brand-600" aria-label="Search">
              <Search className="size-4" />
            </button>
          </form>
          <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1 lg:ml-0">
            <ScopeToggle className="mr-1 hidden sm:grid" />
            <ScopeToggle size="sm" className="mr-0.5 max-[399px]:w-[96px] sm:hidden" />
            <MobileSearch />
            <HeaderBell className="max-sm:hidden" />
            <AccountMenu />
            <CartIcons />
          </div>
        </div>

        {/* Category nav */}
        <div className="hidden border-t border-line/70 lg:block">
          <div className="wrap flex h-[52px] items-center gap-6">
            <MegaMenu categories={categories} />
            <nav className="flex flex-1 items-center gap-1 overflow-x-auto no-scrollbar">
              {NAV.map((n) =>
                "hot" in n && n.hot ? (
                  <Link key={n.href} href={n.href} data-nav={n.key} data-testid="nav-courses" className="relative mx-1 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-brand to-glow px-3.5 py-1.5 text-[13px] font-bold text-white shadow-glow transition hover:-translate-y-0.5 hover:brightness-110">
                    <GraduationCap className="size-4" /> {n.label}
                    <span className="absolute -right-1 -top-1 flex size-3"><span className="absolute inline-flex size-full animate-ping rounded-full bg-gold opacity-75" /><span className="relative inline-flex size-3 rounded-full bg-gold" /></span>
                  </Link>
                ) : (
                  <Link key={n.href} href={n.href} data-nav={n.key} className="whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-medium text-ink/80 transition hover:bg-mist hover:text-ink">
                    {n.label}
                  </Link>
                ),
              )}
              <Link href="/shop/deals" data-nav="deals" className="flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-semibold text-sale transition hover:bg-sale/5">
                <Flame className="size-4" /> Deals
              </Link>
            </nav>
            <Link href="/start" className="group flex items-center gap-2 rounded-full border border-brand/20 bg-brand-50 px-4 py-2 text-[13px] font-semibold text-brand transition hover:border-brand hover:bg-brand hover:text-white">
              <Rocket className="size-4 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /> Start your business
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
