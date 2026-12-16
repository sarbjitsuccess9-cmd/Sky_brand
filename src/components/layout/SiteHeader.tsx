import Link from "next/link";
import { Flame, GraduationCap, Headphones, Package, Rocket, Search, Store, Truck } from "lucide-react";
import { getSession } from "@/lib/session";
import { listCategories } from "@/features/catalog/queries";
import { getAppConfig } from "@/features/appConfig/queries";
import { AnnouncementBar } from "@/features/appConfig/components/AnnouncementBar";
import { PanelBell } from "@/features/notifications/components/PanelBell";
import { Logo } from "./Logo";
import { AccountMenu, CartIcons, MegaMenu, MobileMenu, MobileSearch, ScopeLoaderHost, ScopeToggle } from "./HeaderClient";

const NAV = [
  { href: "/shop", label: "Products" },
  { href: "/business", label: "Start any business" },
  { href: "/experts", label: "Experts" },
  { href: "/you#plans", label: "Plans" },
  { href: "/learn", label: "Degrees & Courses", hot: true },
  { href: "/webinars", label: "Webinars" },
  { href: "/stores", label: "Stores" },
  { href: "/mlm", label: "MLM" },
  { href: "/sales", label: "Sales" },
  { href: "/shop?b2b=1", label: "B2B & Bulk" },
  { href: "/support", label: "Support" },
];

export async function SiteHeader() {
  const [session, categories, config] = await Promise.all([getSession(), listCategories(), getAppConfig()]);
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
          <MobileMenu categories={categories} session={session} />
          <Logo />
          <form action="/shop" className="hidden h-12 flex-1 items-center rounded-full border border-line bg-mist pl-2 transition focus-within:border-brand focus-within:bg-white focus-within:ring-4 focus-within:ring-brand/10 lg:flex">
            <select name="cat" aria-label="Category" className="h-9 max-w-40 rounded-full bg-white px-3 text-[13px] font-medium text-ink shadow-card outline-none">
              <option value="">All</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input name="q" placeholder="Search products, services, business ideas…" className="h-full flex-1 bg-transparent px-4 text-[15px] outline-none placeholder:text-faint" />
            <button className="mr-1.5 grid size-9 place-items-center rounded-full bg-brand text-white transition hover:bg-brand-600" aria-label="Search">
              <Search className="size-4" />
            </button>
          </form>
          <div className="ml-auto flex items-center gap-0.5 sm:gap-1 lg:ml-0">
            <ScopeToggle className="mr-1 hidden sm:grid" />
            <ScopeToggle size="sm" className="mr-0.5 sm:hidden" />
            <MobileSearch />
            {session && <PanelBell tone="light" className="max-sm:hidden" />}
            <AccountMenu session={session} />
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
                  <Link key={n.href} href={n.href} data-testid="nav-courses" className="relative mx-1 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-brand to-glow px-3.5 py-1.5 text-[13px] font-bold text-white shadow-glow transition hover:-translate-y-0.5 hover:brightness-110">
                    <GraduationCap className="size-4" /> {n.label}
                    <span className="absolute -right-1 -top-1 flex size-3"><span className="absolute inline-flex size-full animate-ping rounded-full bg-gold opacity-75" /><span className="relative inline-flex size-3 rounded-full bg-gold" /></span>
                  </Link>
                ) : (
                  <Link key={n.href} href={n.href} className="whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-medium text-ink/80 transition hover:bg-mist hover:text-ink">
                    {n.label}
                  </Link>
                ),
              )}
              <Link href="/shop/deals" className="flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-semibold text-sale transition hover:bg-sale/5">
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
