"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Bell,
  Boxes,
  BadgePercent,
  ChevronDown,
  Clapperboard,
  Headset,
  LifeBuoy,
  MessageSquareText,
  Zap,
  Command,
  Landmark,
  LayoutDashboard,
  LogOut,
  Magnet,
  Megaphone,
  Moon,
  Package,
  Palette,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sprout,
  Star,
  Store,
  Sun,
  Truck,
  Undo2,
  Users,
  X,
  Ellipsis,
  type LucideIcon,
} from "lucide-react";
import { Mark } from "@/components/layout/Logo";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { logoutAction } from "@/features/auth/actions";
import { cn } from "@/lib/utils";
import { resolveImage } from "@/lib/media";
import { timeAgo } from "@/lib/format";
import { markNotificationsReadAction } from "./actions";
import { SELLER_NAV, isActive, type NavItem } from "./nav";

const ICONS: Record<string, LucideIcon> = {
  LayoutDashboard, ShoppingBag, Package, Users, BarChart3, Boxes, Star, Undo2, Truck, Settings, Megaphone, Magnet, Sprout, Palette, ShieldCheck, Landmark, BadgePercent, Zap, Clapperboard, MessageSquareText, LifeBuoy, Headset,
};

export type ShellNotification = { id: number; kind: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };

type Props = {
  seller: { name: string; shop: string; email: string; avatar: string | null; role: "vendor" | "retailer" };
  notifications: ShellNotification[];
  unread: number;
  badges: Partial<Record<string, number>>;
  aside?: React.ReactNode;
  children: React.ReactNode;
};

const THEME_KEY = "sky-seller-theme";

export function SellerShell({ seller, notifications, unread, badges, aside, children }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const [dark, setDark] = useState(false);
  const [palette, setPalette] = useState(false);
  const [menu, setMenu] = useState<"more" | "bell" | "me" | "sheet" | null>(null);

  useEffect(() => {
    setDark(document.getElementById("seller-root")?.classList.contains("dark") ?? false);
  }, []);
  const setTheme = useCallback((next: boolean) => {
    setDark(next);
    document.getElementById("seller-root")?.classList.toggle("dark", next);
    // Cookie lets the server render the right theme on the next load (no flash, no inline script).
    document.cookie = `${THEME_KEY}=${next ? "dark" : "light"}; path=/seller; max-age=31536000; samesite=lax`;
    try {
      localStorage.setItem(THEME_KEY, next ? "dark" : "light");
    } catch {}
  }, []);
  const toggleTheme = useCallback(() => setTheme(!document.getElementById("seller-root")?.classList.contains("dark")), [setTheme]);

  // Ctrl/Cmd+K opens the command palette anywhere in the Seller Hub.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      } else if (e.key === "Escape") {
        setMenu(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => setMenu(null), [pathname]);

  const main = SELLER_NAV.filter((n) => n.group === "main");
  const more = SELLER_NAV.filter((n) => n.group !== "main");
  const moreActive = more.some((n) => isActive(pathname, n.href));
  const ticker = notifications.filter((n) => !n.read_at).slice(0, 8);

  return (
    <>
      <div className="seller-aurora" aria-hidden />
      {/* Floating glass navigation */}
      <header className="fixed inset-x-0 top-3 z-50 px-3 sm:top-4">
        <nav className="glass mx-auto flex h-14 max-w-[1320px] items-center gap-1 rounded-full pl-2 pr-2 sm:gap-2" aria-label="Seller Hub">
          <Link href="/seller" className="flex items-center gap-2 rounded-full py-1 pl-1 pr-3" aria-label="Seller Hub home">
            <Mark className="size-9" />
            <span className="hidden leading-none sm:block">
              <span className="ph-strong block text-[14px] font-extrabold tracking-tight">Seller Hub</span>
              <span className="ph-muted block max-w-[9rem] truncate text-[11px]">{seller.shop}</span>
            </span>
          </Link>

          <div className="mx-1 hidden h-7 w-px lg:block" style={{ background: "var(--phoenix-border-color)" }} />

          <ul className="hidden items-center gap-0.5 lg:flex">
            {main.map((n) => (
              <li key={n.href}>
                <NavLink item={n} active={isActive(pathname, n.href)} badge={badges[n.href]} />
              </li>
            ))}
            <li className="relative">
              <button
                type="button"
                onClick={() => setMenu(menu === "more" ? null : "more")}
                className={cn(
                  "flex h-10 items-center gap-1 rounded-full px-3.5 text-[13.5px] font-bold transition-colors",
                  moreActive || menu === "more" ? "ph-primary" : "ph-muted hover:text-[var(--phoenix-emphasis-color)]",
                )}
                style={moreActive ? { background: "rgba(var(--phoenix-primary-rgb), .1)" } : undefined}
                aria-expanded={menu === "more"}
              >
                More <ChevronDown className={cn("size-4 transition-transform", menu === "more" && "rotate-180")} />
              </button>
              {menu === "more" && <MoreMenu items={more} pathname={pathname} badges={badges} onClose={() => setMenu(null)} />}
            </li>
          </ul>

          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPalette(true)}
              className="ph-btn ph-btn-phoenix ph-btn-sm hidden gap-2 md:inline-flex"
              aria-label="Search or jump to (Ctrl+K)"
            >
              <Search className="size-4" />
              <span className="ph-muted font-semibold">Search</span>
              <kbd className="ph-surface rounded-md px-1.5 py-0.5 font-mono text-[10.5px]">Ctrl K</kbd>
            </button>
            <button type="button" onClick={() => setPalette(true)} className="ph-btn ph-btn-ghost ph-btn-icon md:hidden" aria-label="Search">
              <Search className="size-[18px]" />
            </button>
            <div className="mx-1 hidden items-center gap-1.5 sm:flex [--lq-checked:var(--phoenix-primary)]">
              <Sun className="ph-muted size-4" aria-hidden />
              <LiquidToggle checked={dark} onChange={setTheme} label="Dark mode" />
              <Moon className="ph-muted size-4" aria-hidden />
            </div>
            <button type="button" onClick={toggleTheme} className="ph-btn ph-btn-ghost ph-btn-icon sm:hidden" aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}>
              {dark ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenu(menu === "bell" ? null : "bell")}
                className="ph-btn ph-btn-ghost ph-btn-icon relative"
                aria-label={`Notifications${unread ? ` (${unread} unread)` : ""}`}
                aria-expanded={menu === "bell"}
              >
                <Bell className="size-[18px]" />
                {unread > 0 && (
                  <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full px-1 text-[9.5px] font-extrabold text-white" style={{ background: "var(--phoenix-danger)" }}>
                    {unread > 9 ? "9+" : unread}
                  </span>
                )}
              </button>
              {menu === "bell" && <BellMenu items={notifications} unread={unread} onClose={() => setMenu(null)} />}
            </div>
            <div className="relative">
              <button type="button" onClick={() => setMenu(menu === "me" ? null : "me")} className="flex items-center gap-2 rounded-full p-0.5 pr-1" aria-label="Your account" aria-expanded={menu === "me"}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {seller.avatar ? <img src={resolveImage(seller.avatar)} alt="" className="size-9 rounded-full object-cover" /> : <Initials name={seller.name} />}
              </button>
              {menu === "me" && (
                <div className="glass-strong ph-rise absolute right-0 top-12 w-64 rounded-2xl p-2">
                  <div className="px-3 py-2">
                    <p className="ph-strong truncate text-[14px] font-extrabold">{seller.name}</p>
                    <p className="ph-muted truncate text-[12px]">{seller.email}</p>
                    <span className="ph-badge ph-badge-primary mt-2">{seller.role === "vendor" ? "B2B seller" : "Retail seller"}</span>
                  </div>
                  <MenuLink href="/seller/settings" icon={Settings} label="Profile & store settings" />
                  <MenuLink href="/seller/products/new" icon={Plus} label="Add a product" />
                  <MenuLink href="/shop" icon={Store} label="Open the marketplace" />
                  <form action={logoutAction}>
                    <button type="submit" className="ph-hover flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13.5px] font-semibold" style={{ color: "var(--phoenix-danger)" }}>
                      <LogOut className="size-4" /> Sign out
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        </nav>

        {/* Scrolling notifications bar */}
        {ticker.length > 0 && (
          <div className="glass mx-auto mt-2 flex h-8 max-w-[1320px] items-center overflow-hidden rounded-full text-[12px]">
            <span className="z-10 flex h-full shrink-0 items-center gap-1.5 rounded-full px-3 font-extrabold text-white" style={{ background: "var(--phoenix-primary)" }}>
              <Bell className="size-3.5" /> {unread} new
            </span>
            <div className="relative min-w-0 flex-1 overflow-hidden">
              <div className="ph-ticker">
                {[0, 1].map((k) => (
                  <div key={k} className="flex shrink-0 items-center" aria-hidden={k === 1}>
                    {ticker.map((n) => (
                      <Link key={`${k}-${n.id}`} href={n.link || "/seller"} className="ph-strong flex items-center gap-2 whitespace-nowrap px-5 font-semibold hover:underline">
                        <span className="size-1.5 rounded-full" style={{ background: kindColor(n.kind) }} />
                        {n.title}
                        <span className="ph-faint font-normal">· {timeAgo(n.created_at)}</span>
                      </Link>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </header>

      {menu && menu !== "sheet" && <button type="button" aria-label="Close menu" className="fixed inset-0 z-40 cursor-default" onClick={() => setMenu(null)} />}

      <div className={cn("relative z-10 mx-auto max-w-[1320px] px-3 pb-28 sm:px-4 lg:pb-12", ticker.length ? "pt-[7.5rem] sm:pt-32" : "pt-[5.5rem] sm:pt-24")}>
        {aside ? (
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_330px]">
            <aside className="min-w-0 xl:order-2">
              <div className="xl:sticky xl:top-32">{aside}</div>
            </aside>
            <main className="min-w-0 xl:order-1">{children}</main>
          </div>
        ) : (
          <main className="min-w-0">{children}</main>
        )}
      </div>

      {/* Mobile tab bar */}
      <nav className="fixed inset-x-3 bottom-3 z-50 lg:hidden" aria-label="Seller Hub sections">
        <ul className="glass flex h-16 items-stretch justify-around rounded-[1.4rem] px-1 pb-[env(safe-area-inset-bottom)]">
          {main.slice(0, 4).map((n) => {
            const Icon = ICONS[n.icon] ?? LayoutDashboard;
            const active = isActive(pathname, n.href);
            return (
              <li key={n.href} className="flex-1">
                <Link href={n.href} className={cn("flex h-full flex-col items-center justify-center gap-0.5 text-[10.5px] font-bold", active ? "ph-primary" : "ph-muted")}>
                  <Icon className="size-5" />
                  {n.label}
                </Link>
              </li>
            );
          })}
          <li className="flex-1">
            <button type="button" onClick={() => setMenu("sheet")} className="ph-muted flex h-full w-full flex-col items-center justify-center gap-0.5 text-[10.5px] font-bold">
              <Ellipsis className="size-5" />
              More
            </button>
          </li>
        </ul>
      </nav>

      {menu === "sheet" && (
        <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label="All Seller Hub sections">
          <button type="button" aria-label="Close" className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setMenu(null)} />
          <div className="glass-strong ph-rise absolute inset-x-3 bottom-3 max-h-[80dvh] overflow-y-auto rounded-3xl p-3">
            <div className="mb-2 flex items-center justify-between px-2">
              <p className="ph-strong font-extrabold">Everything in your Seller Hub</p>
              <button type="button" onClick={() => setMenu(null)} className="ph-btn ph-btn-ghost ph-btn-icon ph-btn-sm" aria-label="Close">
                <X className="size-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {SELLER_NAV.map((n) => {
                const Icon = ICONS[n.icon] ?? LayoutDashboard;
                return (
                  <Link key={n.href} href={n.href} className={cn("ph-card flex flex-col items-center gap-1.5 p-3 text-center text-[11.5px] font-bold", isActive(pathname, n.href) && "ph-primary")}>
                    <Icon className="size-5" />
                    {n.label}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {palette && <CommandPalette onClose={() => setPalette(false)} onToggleTheme={toggleTheme} router={router} />}
    </>
  );
}

function NavLink({ item, active, badge }: { item: NavItem; active: boolean; badge?: number }) {
  const Icon = ICONS[item.icon] ?? LayoutDashboard;
  return (
    <Link
      href={item.href}
      className={cn("relative flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-bold transition-colors", active ? "ph-primary" : "ph-muted hover:text-[var(--phoenix-emphasis-color)]")}
      style={active ? { background: "rgba(var(--phoenix-primary-rgb), .1)" } : undefined}
      aria-current={active ? "page" : undefined}
    >
      <Icon className="size-4" />
      {item.label}
      {!!badge && (
        <span className="grid min-w-5 place-items-center rounded-full px-1 text-[10px] font-extrabold text-white" style={{ background: "var(--phoenix-warning)" }}>
          {badge}
        </span>
      )}
    </Link>
  );
}

function MoreMenu({ items, pathname, badges, onClose }: { items: NavItem[]; pathname: string; badges: Partial<Record<string, number>>; onClose: () => void }) {
  const groups: { key: NavItem["group"]; label: string }[] = [
    { key: "commerce", label: "Run your store" },
    { key: "grow", label: "Grow your business" },
  ];
  return (
    <div className="glass-strong ph-rise absolute left-0 top-12 z-50 grid w-[30rem] grid-cols-2 gap-3 rounded-3xl p-3">
      {groups.map((g) => (
        <div key={g.key}>
          <p className="ph-faint px-3 pb-1 pt-1 text-[10.5px] font-extrabold uppercase tracking-[0.14em]">{g.label}</p>
          {items
            .filter((i) => i.group === g.key)
            .map((i) => {
              const Icon = ICONS[i.icon] ?? LayoutDashboard;
              return (
                <Link
                  key={i.href}
                  href={i.href}
                  onClick={onClose}
                  className={cn("ph-hover flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-semibold", isActive(pathname, i.href) ? "ph-primary" : "ph-strong")}
                >
                  <Icon className="size-4 opacity-80" />
                  <span className="flex-1">{i.label}</span>
                  {!!badges[i.href] && <span className="ph-badge ph-badge-warning">{badges[i.href]}</span>}
                </Link>
              );
            })}
        </div>
      ))}
    </div>
  );
}

function BellMenu({ items, unread, onClose }: { items: ShellNotification[]; unread: number; onClose: () => void }) {
  return (
    <div className="glass-strong ph-rise absolute right-0 top-12 z-50 w-[min(22rem,calc(100vw-1.5rem))] rounded-3xl p-2">
      <div className="flex items-center justify-between px-3 py-2">
        <p className="ph-strong text-[14px] font-extrabold">Notifications</p>
        {unread > 0 && (
          <form action={markNotificationsReadAction}>
            <button type="submit" className="ph-primary text-[12px] font-bold hover:underline">
              Mark all read
            </button>
          </form>
        )}
      </div>
      <ul className="max-h-[60vh] overflow-y-auto">
        {items.length === 0 && <li className="ph-muted px-3 py-6 text-center text-[13px]">You&apos;re all caught up.</li>}
        {items.map((n) => (
          <li key={n.id}>
            <Link href={n.link || "/seller"} onClick={onClose} className="ph-hover flex gap-3 rounded-2xl px-3 py-2.5">
              <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: n.read_at ? "var(--phoenix-gray-300)" : kindColor(n.kind) }} />
              <span className="min-w-0 flex-1">
                <span className={cn("block text-[13px]", n.read_at ? "ph-muted" : "ph-strong font-bold")}>{n.title}</span>
                {n.body && <span className="ph-muted line-clamp-2 block text-[12px]">{n.body}</span>}
                <span className="ph-faint block text-[11px]" suppressHydrationWarning>
                  {timeAgo(n.created_at)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MenuLink({ href, icon: Icon, label }: { href: string; icon: LucideIcon; label: string }) {
  return (
    <Link href={href} className="ph-hover ph-strong flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-semibold">
      <Icon className="size-4 opacity-80" /> {label}
    </Link>
  );
}

function Initials({ name }: { name: string }) {
  const s = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return (
    <span className="grid size-9 place-items-center rounded-full text-[13px] font-extrabold text-white" style={{ background: "linear-gradient(135deg, var(--phoenix-primary), var(--phoenix-info))" }}>
      {s || "S"}
    </span>
  );
}

function kindColor(kind: string) {
  if (kind === "order") return "var(--phoenix-success)";
  if (kind === "stock" || kind === "warning" || kind === "msme") return "var(--phoenix-warning)";
  if (kind === "return" || kind === "danger") return "var(--phoenix-danger)";
  if (kind === "lead" || kind === "ad") return "var(--phoenix-info)";
  return "var(--phoenix-primary)";
}

type Cmd = { id: string; label: string; hint: string; icon: LucideIcon; run: () => void };

function CommandPalette({ onClose, onToggleTheme, router }: { onClose: () => void; onToggleTheme: () => void; router: ReturnType<typeof useRouter> }) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  const go = useCallback(
    (href: string) => {
      onClose();
      router.push(href);
    },
    [onClose, router],
  );

  const cmds = useMemo<Cmd[]>(() => {
    const term = q.trim();
    const base: Cmd[] = [
      { id: "add", label: "Add a product", hint: "Action", icon: Plus, run: () => go("/seller/products/new") },
      ...SELLER_NAV.map((n) => ({ id: n.href, label: `Go to ${n.label}`, hint: n.keywords ?? "", icon: ICONS[n.icon] ?? LayoutDashboard, run: () => go(n.href) })),
      { id: "ad", label: "Create an ad campaign", hint: "Action promote", icon: Megaphone, run: () => go("/seller/ads") },
      { id: "ship", label: "Set courier charges for a city", hint: "Action shipping", icon: Truck, run: () => go("/seller/shipping") },
      { id: "theme", label: "Toggle dark / light mode", hint: "Action theme", icon: Moon, run: () => (onToggleTheme(), onClose()) },
      { id: "shop", label: "Open the marketplace", hint: "Store", icon: Store, run: () => go("/shop") },
    ];
    const lower = term.toLowerCase();
    const matched = term ? base.filter((c) => `${c.label} ${c.hint}`.toLowerCase().includes(lower)) : base;
    if (!term) return matched;
    return [
      ...matched,
      { id: "q-products", label: `Search products for “${term}”`, hint: "Search", icon: Package, run: () => go(`/seller/products?q=${encodeURIComponent(term)}`) },
      { id: "q-orders", label: `Find orders matching “${term}”`, hint: "Search", icon: ShoppingBag, run: () => go(`/seller/orders?q=${encodeURIComponent(term)}`) },
      { id: "q-customers", label: `Find customers matching “${term}”`, hint: "Search", icon: Users, run: () => go(`/seller/customers?q=${encodeURIComponent(term)}`) },
    ];
  }, [q, go, onClose, onToggleTheme]);

  useEffect(() => setSel(0), [q]);

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center px-3 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Command palette">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="glass-strong ph-rise relative w-full max-w-xl overflow-hidden rounded-3xl">
        <div className="flex items-center gap-3 border-b px-4 ph-border">
          <Command className="ph-primary size-5" />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") (e.preventDefault(), setSel((s) => Math.min(cmds.length - 1, s + 1)));
              else if (e.key === "ArrowUp") (e.preventDefault(), setSel((s) => Math.max(0, s - 1)));
              else if (e.key === "Enter") (e.preventDefault(), cmds[sel]?.run());
              else if (e.key === "Escape") onClose();
            }}
            placeholder="Search products, orders, customers or jump to…"
            className="ph-strong h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[var(--phoenix-gray-400)]"
            aria-label="Command"
          />
          <kbd className="ph-surface ph-muted rounded-md px-1.5 py-0.5 font-mono text-[10.5px]">Esc</kbd>
        </div>
        <ul className="max-h-[55vh] overflow-y-auto p-2" role="listbox">
          {cmds.length === 0 && <li className="ph-muted px-3 py-6 text-center text-[13px]">Nothing matches — try “orders” or “add”.</li>}
          {cmds.map((c, i) => (
            <li key={c.id} role="option" aria-selected={i === sel}>
              <button
                type="button"
                onMouseEnter={() => setSel(i)}
                onClick={c.run}
                className={cn("flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[13.5px] font-semibold", i === sel ? "ph-primary" : "ph-strong")}
                style={i === sel ? { background: "rgba(var(--phoenix-primary-rgb), .1)" } : undefined}
              >
                <c.icon className="size-4 shrink-0 opacity-80" />
                <span className="flex-1 truncate">{c.label}</span>
                {i === sel && <span className="ph-faint text-[11px]">Enter ↵</span>}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
