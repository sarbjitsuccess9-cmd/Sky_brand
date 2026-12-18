"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  CalendarClock,
  MessageSquareText,
  ChevronDown,
  Flame,
  GraduationCap,
  MessageCircle,
  Phone,
  Rocket,
  Tag,
  Users,
  Grid3X3,
  Bell,
  Heart,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  User,
  X,
} from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";
import { logoutAction } from "@/features/auth/actions";
import { Mark } from "./Logo";
import { cn } from "@/lib/utils";
import { idSlug } from "@/lib/format";
import { resolveImage } from "@/lib/media";
import type { Category } from "@/features/catalog/queries";
import { useMe } from "./SessionIsland";
import { inboxPath } from "@/features/notifications/types";

const YOU_PATHS = ["/you", "/start", "/engine"];
export const isYouPath = (p: string) => YOU_PATHS.some((x) => p === x || p.startsWith(`${x}/`));

/* ── US / YOU switch. US = Sky Brand marketplace, YOU = your business (Business Engine). ── */
export function ScopeToggle({ className, size = "md" }: { className?: string; size?: "sm" | "md" }) {
  const pathname = usePathname();
  const router = useRouter();
  const active = isYouPath(pathname) ? "you" : "us";

  const go = (to: "us" | "you") => {
    if (to === active) return;
    // This click is a user gesture: tell the YOU presenter it may start with sound.
    try {
      if (to === "you") sessionStorage.setItem("sky:sound", "1");
    } catch {}
    window.dispatchEvent(new CustomEvent("sky:scope", { detail: to }));
    router.push(to === "you" ? "/you" : "/");
  };

  return (
    <div
      role="tablist"
      aria-label="Choose experience"
      className={cn("relative grid grid-cols-2 rounded-full bg-ink p-1 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)]", size === "sm" ? "w-[112px]" : "w-[150px]", className)}
    >
      <motion.span
        className="absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full bg-gradient-to-r from-brand to-glow shadow-glow"
        animate={{ x: active === "you" ? "100%" : "0%" }}
        transition={{ type: "spring", stiffness: 420, damping: 34 }}
      />
      {(["us", "you"] as const).map((s) => (
        <button
          key={s}
          role="tab"
          aria-selected={active === s}
          onClick={() => go(s)}
          className={cn(
            "relative z-10 rounded-full font-display font-extrabold tracking-wide transition-colors",
            size === "sm" ? "py-1 text-[12px]" : "py-1.5 text-[13px]",
            active === s ? "text-white" : "text-white/55 hover:text-white",
          )}
        >
          {s.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

/** Renders children into <body>, outside the header (its backdrop-blur would trap position:fixed). */
export function BodyPortal({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? createPortal(children, document.body) : null;
}

/** Mounted once in the site header. Plays the full-screen US/YOU transition while the route changes. */
export function ScopeLoaderHost() {
  const pathname = usePathname();
  const [to, setTo] = useState<null | "us" | "you">(null);
  const started = useRef(0);

  useEffect(() => {
    let safety: ReturnType<typeof setTimeout> | undefined;
    const onScope = (e: Event) => {
      started.current = Date.now();
      setTo((e as CustomEvent<"us" | "you">).detail);
      clearTimeout(safety);
      safety = setTimeout(() => setTo(null), 5000); // never leave the overlay up if navigation stalls
    };
    window.addEventListener("sky:scope", onScope);
    return () => {
      window.removeEventListener("sky:scope", onScope);
      clearTimeout(safety);
    };
  }, []);

  useEffect(() => {
    // pathname change = navigation finished; keep the animation on screen for at least 1.1s
    const t = setTimeout(() => setTo(null), Math.max(0, 1100 - (Date.now() - started.current)));
    return () => clearTimeout(t);
  }, [pathname]);

  return (
    <BodyPortal>
      <ScopeLoader to={to} />
    </BodyPortal>
  );
}

function ScopeLoader({ to }: { to: null | "us" | "you" }) {
  return (
    <AnimatePresence>
      {to && (
        <motion.div
          className="fixed inset-0 z-[1000] grid h-dvh w-screen place-items-center overflow-hidden bg-night"
          initial={{ clipPath: "circle(0% at 90% 4%)" }}
          animate={{ clipPath: "circle(150% at 90% 4%)" }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: [0.7, 0, 0.2, 1] }}
        >
          <div className="grid-lines absolute inset-0 opacity-60" />
          <div className="absolute -left-40 top-1/3 size-[520px] rounded-full bg-brand/30 blur-[120px]" />
          <div className="absolute -right-40 bottom-0 size-[420px] rounded-full bg-glow/20 blur-[120px]" />
          <div className="relative text-center">
            <motion.div initial={{ scale: 0.6, rotate: -20, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ delay: 0.15, type: "spring" }}>
              <Mark className="mx-auto size-16" />
            </motion.div>
            <motion.p className="eyebrow mt-6 text-glow" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
              {to === "you" ? "Business Engine" : "Sky Brand Marketplace"}
            </motion.p>
            <motion.h2
              className="mt-2 font-display text-4xl font-extrabold tracking-tight text-white sm:text-6xl"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.32 }}
            >
              {to === "you" ? (
                <>
                  Now it&apos;s about <span className="font-serif font-normal italic text-gradient">you.</span>
                </>
              ) : (
                <>
                  Welcome back to <span className="font-serif font-normal italic text-gradient">us.</span>
                </>
              )}
            </motion.h2>
            <div className="mx-auto mt-8 h-1 w-56 overflow-hidden rounded-full bg-white/10">
              <motion.div className="h-full rounded-full bg-gradient-to-r from-brand to-glow" initial={{ width: "0%" }} animate={{ width: "100%" }} transition={{ duration: 1, ease: "easeInOut" }} />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ── All categories mega menu ─────────────────────────────────────────────────────────── */
export function MegaMenu({ categories }: { categories: Category[] }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  return (
    <div className="relative" onMouseLeave={() => setOpen(false)}>
      <button
        onClick={() => setOpen((o) => !o)}
        onMouseEnter={() => setOpen(true)}
        className="flex h-10 items-center gap-2 rounded-full bg-brand pl-3 pr-4 text-[13px] font-semibold text-white shadow-[0_8px_20px_-8px_rgb(20_99_255/0.9)] transition hover:bg-brand-600"
        aria-expanded={open}
      >
        <Grid3X3 className="size-4" /> All Categories <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.2 }}
            className="absolute left-0 top-full z-50 w-[min(92vw,1040px)] pt-3"
          >
            <div className="grid grid-cols-[1fr_280px] overflow-hidden rounded-3xl border border-line bg-white shadow-lift">
              <div className="grid grid-cols-4 gap-1 p-4">
                {categories.map((c) => (
                  <Link key={c.id} href={`/shop/category/${idSlug(c.id, c.name)}`} className="group flex items-center gap-3 rounded-2xl p-2 transition hover:bg-mist">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={resolveImage(c.image)} alt="" className="size-12 rounded-xl object-cover transition group-hover:scale-105" loading="lazy" />
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold text-ink">{c.name}</span>
                      <span className="text-[11px] text-faint">{c.product_count} products</span>
                    </span>
                  </Link>
                ))}
              </div>
              <Link href="/start" className="group relative flex flex-col justify-end overflow-hidden bg-night p-5 text-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/media/banners/banner-entrepreneur.jpg" alt="" className="absolute inset-0 size-full object-cover opacity-60 transition duration-700 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-night via-night/40 to-transparent" />
                <div className="relative">
                  <p className="eyebrow text-glow">Entrepreneur plan</p>
                  <p className="mt-1 font-display text-2xl font-bold leading-tight">Turn your idea into a business</p>
                  <p className="mt-1 text-[13px] text-white/70">2 months free · no card needed</p>
                  <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-glow">Start the wizard →</span>
                </div>
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── Cart / wishlist icons with live counts ───────────────────────────────────────────── */
export function CartIcons() {
  const { count, wishlist, ready } = useCart();
  return (
    <>
      <Link href="/account/wishlist" className="relative hidden size-10 place-items-center rounded-full text-ink transition hover:bg-mist sm:grid" aria-label="Wishlist">
        <Heart className="size-5" />
        {ready && wishlist.length > 0 && <Dot n={wishlist.length} />}
      </Link>
      <Link href="/cart" className="relative grid size-9 sm:size-10 place-items-center rounded-full text-ink transition hover:bg-mist" aria-label={`Cart, ${count} items`}>
        <ShoppingBag className="size-5" />
        {ready && count > 0 && <Dot n={count} />}
      </Link>
    </>
  );
}
function Dot({ n }: { n: number }) {
  return (
    <motion.span
      key={n}
      initial={{ scale: 0.4 }}
      animate={{ scale: 1 }}
      className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-brand px-1 text-[10px] font-bold text-white ring-2 ring-white"
    >
      {n > 99 ? "99+" : n}
    </motion.span>
  );
}

/* ── Account menu ─────────────────────────────────────────────────────────────────────── */
export function AccountMenu() {
  const session = useMe();
  const [open, setOpen] = useState(false);
  if (!session) {
    return (
      <Link href="/login" data-guest className="hidden h-10 items-center gap-2 rounded-full px-3 text-[13px] font-semibold text-ink transition hover:bg-mist md:flex">
        <User className="size-5" /> Sign in
      </Link>
    );
  }
  const links =
    session.role === "entrepreneur"
      ? [
          { href: "/engine", label: "Business Engine", icon: LayoutDashboard },
          { href: "/engine/storefront", label: "My storefront", icon: Store },
          { href: "/engine/orders", label: "Orders", icon: Package },
        ]
      : session.role === "admin"
        ? [{ href: "/admin", label: "Admin panel", icon: LayoutDashboard }]
        : session.role === "vendor" || session.role === "retailer"
          ? [
              { href: "/seller", label: "Seller Hub", icon: LayoutDashboard },
              { href: "/seller/orders", label: "Orders", icon: Package },
            ]
          : session.role === "network"
            ? [{ href: "/network", label: "My network", icon: LayoutDashboard }]
            : session.role === "franchise"
              ? [{ href: "/franchise", label: "Franchise desk", icon: LayoutDashboard }]
              : session.role === "pro"
                ? [{ href: "/pro", label: "Partner desk", icon: LayoutDashboard }, { href: "/pro/leads", label: "Enquiries", icon: Package }]
                : [
            { href: "/account", label: "My orders", icon: Package },
            { href: "/account/wishlist", label: "Wishlist", icon: Heart },
            { href: "/account/messages", label: "Messages", icon: MessageSquareText },
            { href: "/start", label: "Start a business", icon: Sparkles },
          ];
  // Every signed-in member can learn and book experts.
  if (session.role !== "admin")
    links.push({ href: "/learn/my", label: "My courses", icon: GraduationCap }, { href: "/experts/bookings", label: "My expert sessions", icon: CalendarClock });
  return (
    <div className="relative hidden md:block" onMouseLeave={() => setOpen(false)}>
      <button onClick={() => setOpen((o) => !o)} onMouseEnter={() => setOpen(true)} className="flex h-10 items-center gap-2 rounded-full pl-1 pr-3 transition hover:bg-mist">
        <span className="grid size-8 place-items-center rounded-full bg-gradient-to-br from-brand to-night-3 text-[12px] font-bold text-white">
          {session.name.slice(0, 1).toUpperCase()}
        </span>
        <span className="max-w-24 truncate text-[13px] font-semibold">{session.name.split(" ")[0]}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} className="absolute right-0 top-full z-50 w-60 pt-2">
            <div className="overflow-hidden rounded-2xl border border-line bg-white p-1.5 shadow-lift">
              <div className="px-3 py-2">
                <p className="truncate text-sm font-semibold">{session.name}</p>
                <p className="truncate text-xs text-muted">{session.email}</p>
              </div>
              {links.map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm hover:bg-mist">
                  <Icon className="size-4 text-muted" /> {label}
                </Link>
              ))}
              <form action={logoutAction}>
                <button className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-sale hover:bg-sale/5">
                  <LogOut className="size-4" /> Sign out
                </button>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── Mobile: search toggle + slide-down search ────────────────────────────────────────── */
export function MobileSearch() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen((o) => !o)} className="grid size-9 sm:size-10 place-items-center rounded-full hover:bg-mist lg:hidden" aria-label="Search">
        {open ? <X className="size-5" /> : <Search className="size-5" />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.form
            action="/shop"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="absolute inset-x-0 top-full z-40 border-b border-line bg-white p-3 shadow-card lg:hidden"
          >
            <div className="flex h-11 items-center gap-2 rounded-full border border-line bg-mist px-4">
              <Search className="size-4 text-faint" />
              <input autoFocus name="q" placeholder="Search products, services, business ideas…" className="h-full flex-1 bg-transparent text-[15px] outline-none" />
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </>
  );
}

/* ── Mobile drawer menu ───────────────────────────────────────────────────────────────── */
export function MobileMenu({ categories }: { categories: Category[] }) {
  const session = useMe();
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  return (
    <>
      <button onClick={() => setOpen(true)} className="grid size-10 place-items-center rounded-full hover:bg-mist lg:hidden" aria-label="Menu">
        <Menu className="size-5" />
      </button>
      <BodyPortal>
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-[80] lg:hidden">
            <motion.div className="absolute inset-0 bg-ink/50 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.nav
              className="absolute inset-y-0 left-0 flex w-[86%] max-w-sm flex-col overflow-y-auto bg-white pt-safe"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 340, damping: 36 }}
            >
              <div className="flex items-center justify-between border-b border-line p-4">
                <span className="font-display text-lg font-bold">Menu</span>
                <button onClick={() => setOpen(false)} className="grid size-9 place-items-center rounded-full hover:bg-mist" aria-label="Close menu">
                  <X className="size-5" />
                </button>
              </div>
              <div className="p-4">
                <ScopeToggle className="w-full" />
              </div>
              <div className="grid grid-cols-2 gap-2 px-4">
                {[
                  ["/shop/deals", "Today's deals"],
                  ["/business", "Start any business"],
                  ["/ideas", "Business ideas"],
                  ["/services", "Services"],
                  ["/experts", "Talk to an expert"],
                  ["/learn", "Degrees & Courses"],
                  ["/webinars", "Webinars & events"],
                  ["/you#plans", "Plans"],
                  ["/stores", "Stores"],
                  ["/shop?b2b=1", "B2B & bulk"],
                  ["/support", "Support"],
                ].map(([href, label]) => (
                  <Link key={href} href={href} className={href === "/learn" ? "relative rounded-xl bg-gradient-to-r from-brand to-glow px-3 py-3 text-[13px] font-bold text-white shadow-glow" : "rounded-xl bg-mist px-3 py-3 text-[13px] font-semibold"}>
                    {label}
                    {href === "/learn" && <span className="absolute -right-1 -top-1 size-3 rounded-full bg-gold ring-2 ring-white" />}
                  </Link>
                ))}
              </div>
              <p className="eyebrow px-4 pb-2 pt-6 text-muted">Shop by category</p>
              <div className="flex flex-col px-2 pb-6">
                {categories.map((c) => (
                  <Link key={c.id} href={`/shop/category/${idSlug(c.id, c.name)}`} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-mist">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={resolveImage(c.image)} alt="" className="size-9 rounded-lg object-cover" loading="lazy" />
                    <span className="text-sm font-medium">{c.name}</span>
                  </Link>
                ))}
              </div>
              <div className="mt-auto border-t border-line p-4">
                {session ? (
                  <form action={logoutAction}>
                    <Link href={inboxPath(session.role)} onClick={() => setOpen(false)} className="mb-2 flex w-full items-center justify-center gap-2 rounded-full bg-mist py-3 text-sm font-semibold">
                      <Bell className="size-4" /> Inbox &amp; notifications
                    </Link>
                    <button className="w-full rounded-full border border-line py-3 text-sm font-semibold">Sign out</button>
                  </form>
                ) : (
                  <Link href="/login" className="block w-full rounded-full bg-ink py-3 text-center text-sm font-semibold text-white">
                    Sign in
                  </Link>
                )}
              </div>
            </motion.nav>
          </div>
        )}
      </AnimatePresence>
      </BodyPortal>
    </>
  );
}

/* ── Bottom tab bar — makes the site feel like the native app on phones ───────────────── */
const TAB_ICON: Record<string, typeof Home> = { Home, Grid3X3, Sparkles, ShoppingBag, User, Heart, Search, Store, Package, Rocket, GraduationCap, MessageCircle, Phone, Users, Tag, Flame };
const DEFAULT_TABS = [
  { href: "/", label: "Home", icon: "Home" },
  { href: "/shop", label: "Shop", icon: "Grid3X3" },
  { href: "/you", label: "YOU", icon: "Sparkles", center: true },
  { href: "/cart", label: "Cart", icon: "ShoppingBag" },
  { href: "/account", label: "Account", icon: "User" },
];
function tabOn(href: string, p: string) {
  const h = href.split("?")[0]!;
  if (h === "/") return p === "/";
  if (h === "/you") return isYouPath(p);
  if (h === "/cart") return p.startsWith("/cart") || p.startsWith("/checkout");
  if (h === "/account") return p.startsWith("/account") || p.startsWith("/login");
  return p === h || p.startsWith(`${h}/`);
}

export function MobileTabBar({ items }: { items?: { href: string; label: string; icon: string; center?: boolean }[] }) {
  const pathname = usePathname();
  const { count, ready } = useCart();
  const [typing, setTyping] = useState(false); // hide while a text field is focused so the keyboard never sits on top of a second bar
  const [away, setAway] = useState(false); // slides down while reading (scrolling down), comes back on any scroll up
  // Items come from Admin → App settings ("tabbar"); the default is the classic five.
  const tabs = (items && items.length >= 3 ? items : DEFAULT_TABS).map((t) => ({ ...t, Icon: TAB_ICON[t.icon] ?? Home, on: tabOn(t.href, pathname) }));

  useEffect(() => {
    const field = (t: EventTarget | null) => t instanceof HTMLElement && (t.matches("input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]), textarea, select, [contenteditable=true]"));
    const inn = (e: FocusEvent) => field(e.target) && setTyping(true);
    const out = () => setTyping(false);
    let last = window.scrollY;
    const scroll = () => {
      const y = window.scrollY, d = y - last;
      if (Math.abs(d) < 12) return; // ignore jitter
      setAway(d > 0 && y > 160);
      last = y;
    };
    document.addEventListener("focusin", inn);
    document.addEventListener("focusout", out);
    window.addEventListener("scroll", scroll, { passive: true });
    return () => { document.removeEventListener("focusin", inn); document.removeEventListener("focusout", out); window.removeEventListener("scroll", scroll); };
  }, []);
  useEffect(() => setAway(false), [pathname]); // a new page always starts with the bar visible

  const tap = (e: React.MouseEvent, href: string, on: boolean) => {
    try { (window as unknown as { Capacitor?: { Plugins?: { Haptics?: { impact?: (o: { style: string }) => void } } } }).Capacitor?.Plugins?.Haptics?.impact?.({ style: "LIGHT" }); } catch { /* not in the app */ }
    if (on && pathname === href.split("?")[0]) { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); } // tapping the current tab goes back to the top, like a native app
  };

  return (
    <nav
      className={cn("fixed inset-x-0 bottom-0 z-50 border-t border-line bg-white/95 pb-safe shadow-[0_-8px_24px_-12px_rgb(0_0_0/0.18)] backdrop-blur-xl transition-transform duration-300 lg:hidden", (typing || away) && "translate-y-full")}
      aria-label="App navigation"
      data-tabbar
    >
      <div className="mx-auto grid max-w-lg" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map(({ href, label, Icon, on, center }) => (
          <Link key={href} href={href} onClick={(e) => tap(e, href, on)} aria-current={on ? "page" : undefined} aria-label={href === "/cart" && ready && count > 0 ? `${label}, ${count} items` : label}
            className="group relative flex min-h-[58px] touch-manipulation select-none flex-col items-center justify-center gap-0.5 text-[11px] font-semibold leading-none active:scale-95 [-webkit-tap-highlight-color:transparent]">
            {center ? (
              <span className={cn("-mt-6 grid size-[52px] place-items-center rounded-2xl bg-gradient-to-br from-brand to-glow text-white shadow-glow ring-4 ring-white transition", on && "scale-105")}>
                <Icon className="size-[22px]" />
              </span>
            ) : (
              <span className={cn("relative grid h-8 w-14 place-items-center rounded-full transition-colors", on ? "bg-brand/10" : "group-active:bg-mist")}>
                <Icon className={cn("size-[22px] transition", on ? "text-brand" : "text-muted")} strokeWidth={on ? 2.4 : 2} />
                {href === "/cart" && ready && count > 0 && (
                  <span className="absolute right-1.5 top-0 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-brand px-1 text-[10px] font-bold text-white ring-2 ring-white">{count > 99 ? "99+" : count}</span>
                )}
              </span>
            )}
            <span className={cn(on ? "text-brand" : "text-muted", center && "mt-0.5")}>{label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
