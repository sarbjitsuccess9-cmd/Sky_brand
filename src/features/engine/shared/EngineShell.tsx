"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BadgeIndianRupee,
  Bell,
  BookOpen,
  Boxes,
  Building2,
  ExternalLink,
  FileCheck2,
  FileText,
  Home,
  Lightbulb,
  Menu,
  MessageCircle,
  Package,
  Paintbrush,
  Rocket,
  Briefcase,
  Megaphone,
  Settings,
  ShoppingBag,
  Tag,
  Truck,
  X,
  type LucideIcon,
  BadgePercent,
  CalendarDays,
  Clapperboard,
  LifeBuoy,
  MessageSquareText,
  Zap,
  Receipt,
  CreditCard,
  Landmark,
  Share2,
  Inbox,
  Magnet,
  Network,
  Plane,
  UserSquare2,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Mark } from "@/components/layout/Logo";
import { logoutAction } from "@/features/auth/actions";
import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: LucideIcon; badge?: number; tag?: string };

export function EngineShell({
  name,
  email,
  businessName,
  logo,
  storeUrl,
  planLabel,
  networking = false,
  models = [],
  primaryModel = "shop",
  daysLeft,
  trial,
  unread,
  children,
}: {
  name: string;
  /** Show the MLM business entry (only for businesses that chose Networking). */
  networking?: boolean;
  /** Business models the entrepreneur chose (src/features/models). */
  models?: string[];
  primaryModel?: string;
  email: string;
  businessName: string;
  logo: string | null;
  storeUrl: string | null;
  planLabel: string;
  daysLeft: number | null;
  trial: boolean;
  unread: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [more, setMore] = useState(false);
  useEffect(() => setMore(false), [pathname]);

  const offerLabel: Record<string, string> = { route: "Routes & fares", stay: "Rooms & rates", slots: "Services & slots", tickets: "Events & tickets", quotes: "Quote lines", listings: "Listings", menu: "Menus", plans: "Plans", auctions: "Auctions & tenders", donations: "Campaigns" };
  const bookLabel: Record<string, string> = { route: "Bookings & manifest", stay: "Reservations", slots: "Appointments", tickets: "Tickets & entry", quotes: "Quote requests", listings: "Enquiries", menu: "Food orders", plans: "Members", auctions: "Bids & winners", donations: "Supporters" };
  const offerModels = models.filter((m) => m in offerLabel);
  const lead = offerModels.includes(primaryModel) ? primaryModel : offerModels[0];
  const modelItems: NavItem[] = lead
    ? [
        { href: "/engine/offers", label: offerModels.length > 1 ? "Offers & fares" : offerLabel[lead]!, icon: Plane },
        { href: "/engine/bookings", label: offerModels.length > 1 ? "Bookings & requests" : bookLabel[lead]!, icon: Inbox },
      ]
    : [];
  if (models.includes("portfolio")) modelItems.push({ href: "/engine/portfolio", label: "Portfolio & resume", icon: UserSquare2 });
  const groups: { title: string; items: NavItem[] }[] = [
    { title: "Overview", items: [{ href: "/engine", label: "Dashboard", icon: Home }] },
    {
      title: "Build",
      items: [
        { href: "/engine/brand", label: "Brand", icon: Building2 },
        ...modelItems,
        { href: "/engine/products", label: "Products", icon: Package },
        { href: "/engine/pricing", label: "Pricing", icon: Tag },
        { href: "/engine/storefront", label: "Storefront", icon: Paintbrush },
        { href: "/engine/pdf", label: "PDF designer", icon: FileText },
      ],
    },
    {
      title: "Run",
      items: [
        { href: "/engine/orders", label: "Orders", icon: ShoppingBag },
        { href: "/engine/invoices", label: "Invoices & bills", icon: Receipt },
        { href: "/engine/books", label: "Books & tax", icon: Landmark },
        { href: "/engine/messages", label: "Business chat", icon: MessageSquareText },
        { href: "/engine/suppliers", label: "Suppliers", icon: Truck },
        { href: "/engine/supply", label: "Supply network", icon: Network },
        { href: "/engine/enquiries", label: "Enquiries", icon: Inbox },
        { href: "/engine/ideas", label: "Ideas", icon: Lightbulb },
        { href: "/engine/documents", label: "Documents", icon: FileCheck2 },
      ],
    },
    {
      title: "Grow",
      items: [
        { href: "/engine/growth", label: "Growth", icon: Rocket },
        { href: "/engine/leadgen", label: "Lead generator", icon: Magnet },
        { href: "/engine/promote", label: "Promote", icon: Megaphone },
        { href: "/engine/future", label: "Future ventures", icon: Rocket },
        { href: "/engine/ads", label: "Sky Ads", icon: BadgeIndianRupee },
        { href: "/engine/sales", label: "Upcoming sales", icon: BadgePercent },
        { href: "/engine/influencers", label: "Creators & influencers", icon: Clapperboard },
        { href: "/engine/mlm", label: "NICI engine", icon: Share2, tag: "HOT" },
        { href: "/engine/events", label: "Meetings & events", icon: CalendarDays },
        { href: "/engine/team", label: "Team & chat", icon: MessageCircle, badge: unread },
        { href: "/engine/hiring", label: "Hiring", icon: Briefcase },
        { href: "/engine/learn", label: "Learn", icon: BookOpen },
      ],
    },
    {
      title: "Account",
      items: [
        { href: "/engine/funding", label: "Funding & loans", icon: Landmark },
        { href: "/engine/notifications", label: "Inbox", icon: Bell },
        { href: "/engine/billing", label: "Plan & billing", icon: BadgeIndianRupee },
        { href: "/engine/gateways", label: "Payment gateways", icon: CreditCard },
        { href: "/engine/help", label: "Talk to us", icon: LifeBuoy },
        { href: "/engine/settings", label: "Settings", icon: Settings },
      ],
    },
  ];
  // The MLM business builder is only for businesses that chose Networking in the wizard / setup.
  const all = groups.flatMap((g) => g.items);
  const isOn = (href: string) => (href === "/engine" ? pathname === "/engine" : pathname === href || pathname.startsWith(`${href}/`));
  const current = all.find((i) => isOn(i.href)) ?? all[0]!;
  const tabs: NavItem[] = [all[0]!, all.find((i) => i.href === "/engine/orders")!, all.find((i) => i.href === "/engine/products")!, all.find((i) => i.href === "/engine/team")!];

  return (
    <div className="min-h-dvh bg-mist">
      {/* Sidebar (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[260px] flex-col bg-night text-white lg:flex">
        <div className="flex items-center gap-3 px-5 pb-4 pt-5">
          <Link href="/" aria-label="Sky Brand home">
            <Mark className="size-9" />
          </Link>
          <div className="min-w-0 leading-tight">
            <p className="font-display text-[15px] font-extrabold tracking-tight">Business Engine</p>
            <p className="truncate text-[11px] text-white/50">{businessName}</p>
          </div>
        </div>
        <nav className="no-scrollbar flex-1 space-y-4 overflow-y-auto px-3 pb-4">
          {groups.map((g) => (
            <div key={g.title}>
              <p className="eyebrow px-3 pb-1.5 text-white/35">{g.title}</p>
              <ul className="space-y-0.5">
                {g.items.map((i) => (
                  <li key={i.href}>
                    <SideLink item={i} on={isOn(i.href)} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="space-y-3 border-t border-white/10 p-4">
          <Link href="/engine/billing" className="block rounded-2xl bg-gradient-to-br from-brand/30 to-glow/10 p-3.5 ring-1 ring-white/10 transition hover:ring-glow/50">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-glow">{trial ? "Free trial" : "Current plan"}</p>
            <p className="mt-0.5 font-display text-[15px] font-bold">{planLabel}</p>
            {daysLeft !== null && (
              <p className="text-[12px] text-white/60">{daysLeft >= 0 ? `${daysLeft} days left` : `Ended ${-daysLeft} days ago`}</p>
            )}
          </Link>
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-white/10 text-sm font-bold">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {logo ? <img src={logo} alt="" className="size-full object-cover" /> : name.slice(0, 1)}
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-[13px] font-semibold">{name}</p>
              <p className="truncate text-[11px] text-white/50">{email}</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Top bar */}
      <header className="sticky top-0 z-30 border-b border-line bg-white/85 pt-safe backdrop-blur-xl lg:pl-[260px]">
        <div className="flex h-14 items-center gap-3 px-4 sm:px-6 lg:h-16">
          <Link href="/engine" className="lg:hidden" aria-label="Dashboard">
            {/* Standalone file: the inline <Mark> gradient id is shared with the (hidden) sidebar copy. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/media/brand/mark.svg" alt="" className="size-8" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="hidden text-[11px] text-faint sm:block">Business Engine</p>
            <p className="truncate font-display text-[15px] font-bold leading-tight">{current.label}</p>
          </div>
          <StageEngineSwitch storeUrl={storeUrl} />
          <NotificationBell inboxHref="/engine/notifications" tone="light" />
          <form action={logoutAction} className="hidden lg:block">
            <button className="rounded-full px-3 py-2 text-[13px] font-semibold text-muted hover:bg-mist hover:text-ink">Sign out</button>
          </form>
        </div>
      </header>

      <main className="px-4 pb-28 pt-5 sm:px-6 lg:pb-10 lg:pl-[284px] lg:pr-8 lg:pt-7">
        <div className="mx-auto max-w-[1320px]">{children}</div>
      </main>

      {/* Phone bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/92 pb-safe backdrop-blur-xl lg:hidden" aria-label="Engine navigation">
        <div className="mx-auto grid max-w-md grid-cols-5">
          {tabs.map((t) => (
            <Link key={t.href} href={t.href} className="relative flex flex-col items-center gap-0.5 py-2 text-[10px] font-semibold">
              <t.icon className={cn("size-[22px]", isOn(t.href) ? "text-brand" : "text-muted")} />
              <span className={isOn(t.href) ? "text-brand" : "text-muted"}>{t.label === "Team & chat" ? "Chat" : t.label}</span>
              {!!t.badge && <span className="absolute right-4 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-sale px-1 text-[9px] text-white">{t.badge}</span>}
            </Link>
          ))}
          <button onClick={() => setMore(true)} className="flex flex-col items-center gap-0.5 py-2 text-[10px] font-semibold text-muted">
            <Menu className="size-[22px]" /> More
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {more && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="All Engine sections">
            <motion.div className="absolute inset-0 bg-ink/50 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMore(false)} />
            <motion.div
              className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-3xl bg-white pb-safe"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 34 }}
            >
              <div className="sticky top-0 flex items-center justify-between border-b border-line bg-white px-5 py-4">
                <p className="font-display text-lg font-bold">Business Engine</p>
                <button onClick={() => setMore(false)} className="grid size-9 place-items-center rounded-full hover:bg-mist" aria-label="Close">
                  <X className="size-5" />
                </button>
              </div>
              <div className="space-y-5 p-5">
                {groups.map((g) => (
                  <div key={g.title}>
                    <p className="eyebrow pb-2 text-faint">{g.title}</p>
                    <div className="grid grid-cols-3 gap-2">
                      {g.items.map((i) => (
                        <Link key={i.href} href={i.href} className={cn("flex flex-col items-center gap-1.5 rounded-2xl p-3 text-center text-[12px] font-semibold", isOn(i.href) ? "bg-brand text-white" : "bg-mist text-ink")}>
                          <i.icon className="size-5" /> {i.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                ))}
                <div className="flex gap-2">
                  {storeUrl && (
                    <a href={storeUrl} target="_blank" rel="noreferrer" className="flex flex-1 items-center justify-center gap-2 rounded-full bg-ink py-3 text-sm font-semibold text-white">
                      <ExternalLink className="size-4" /> View storefront
                    </a>
                  )}
                  <form action={logoutAction} className="flex-1">
                    <button className="w-full rounded-full border border-line py-3 text-sm font-semibold">Sign out</button>
                  </form>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SideLink({ item, on }: { item: NavItem; on: boolean }) {
  return (
    <Link
      href={item.href}
      className={cn(
        "group relative flex items-center gap-3 rounded-xl px-3 py-[7px] text-[13.5px] font-medium transition",
        on ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white",
      )}
    >
      {on && <motion.span layoutId="eng-side-active" className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-glow" />}
      <item.icon className={cn("size-[18px] transition", on ? "text-glow" : "group-hover:translate-x-0.5")} />
      <span className="flex-1">{item.label}</span>
      {item.tag && <span className="rounded-full bg-gradient-to-r from-orange-500 to-rose-500 px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide text-white shadow-sm">{item.tag}</span>}
      {!!item.badge && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-sale px-1.5 text-[10px] font-bold text-white">{item.badge}</span>}
    </Link>
  );
}

/** Stage = the live storefront customers see; Engine = this back office. */
function StageEngineSwitch({ storeUrl }: { storeUrl: string | null }) {
  return (
    <div className="flex items-center rounded-full bg-mist p-1 ring-1 ring-line" role="group" aria-label="Stage or Engine">
      {storeUrl ? (
        <a
          href={storeUrl}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold text-muted transition hover:text-ink"
          title="Open your live storefront"
        >
          <Boxes className="size-3.5" /> Stage
        </a>
      ) : (
        <Link href="/engine/storefront" className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold text-muted hover:text-ink">
          <Boxes className="size-3.5" /> Stage
        </Link>
      )}
      <span className="flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-[12px] font-semibold text-white shadow-card">
        <Settings className="size-3.5" /> Engine
      </span>
    </div>
  );
}
