"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BadgePercent,
  BookOpen,
  Boxes,
  Briefcase,
  CalendarClock,
  FileCheck2,
  FolderTree,
  GraduationCap,
  Headset,
  Image as ImageIcon,
  Inbox,
  Landmark,
  Receipt,
  LayoutDashboard,
  Mail,
  Menu,
  MessageSquare,
  Package,
  Network,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  ShoppingCart,
  Tags,
  UserRoundCheck,
  Video,
  Users,
  X,
  Megaphone,
} from "lucide-react";
import { Mark } from "@/components/layout/Logo";
import { cn } from "@/lib/utils";
import type { SidebarCounts } from "../queries";

type Item = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; badge?: keyof SidebarCounts };
const GROUPS: { title: string; items: Item[] }[] = [
  { title: "", items: [{ href: "/admin", label: "Overview", icon: LayoutDashboard }] },
  {
    title: "Commerce",
    items: [
      { href: "/admin/orders", label: "Orders", icon: ShoppingCart, badge: "orders" },
      { href: "/admin/products", label: "Products", icon: Package },
      { href: "/admin/categories", label: "Categories", icon: FolderTree },
      { href: "/admin/banners", label: "Banners", icon: ImageIcon },
      { href: "/admin/sales", label: "Upcoming sales", icon: BadgePercent },
      { href: "/admin/visibility", label: "Visibility & reviews", icon: Megaphone },
    ],
  },
  {
    title: "Entrepreneurs",
    items: [
      { href: "/admin/entrepreneurs", label: "Entrepreneurs", icon: Users },
      { href: "/admin/documents", label: "Documents", icon: FileCheck2, badge: "docs" },
      { href: "/admin/meetings", label: "Meetings", icon: CalendarClock, badge: "meetings" },
      { href: "/admin/messages", label: "Messages", icon: MessageSquare, badge: "messages" },
      { href: "/admin/messages-audit", label: "Message audit", icon: MessageSquare },
      { href: "/admin/experts", label: "Experts", icon: UserRoundCheck },
      { href: "/admin/influencers", label: "Influencers", icon: Video },
      { href: "/admin/webinars", label: "Webinars", icon: Video },
      { href: "/admin/mlm", label: "MLM network", icon: Network },
      { href: "/admin/mlm-programs", label: "MLM programmes", icon: Network },
      { href: "/admin/mlm-media", label: "MLM videos & ads", icon: Network },
      { href: "/admin/seller-desk", label: "Seller desk", icon: ShieldCheck },
      { href: "/admin/lender-desk", label: "Lender desk", icon: Landmark },
      { href: "/admin/invoices", label: "Invoices", icon: Receipt },
      { href: "/admin/support", label: "Support & payments", icon: Headset },
    ],
  },
  {
    title: "Platform",
    items: [
      { href: "/admin/business-types", label: "Business types", icon: Boxes },
      { href: "/admin/plans", label: "Plans & trial", icon: Tags },
      { href: "/admin/tutorials", label: "Tutorials", icon: BookOpen },
      { href: "/admin/academy/courses", label: "Degrees & courses", icon: GraduationCap },
      { href: "/admin/leads", label: "Leads", icon: Briefcase, badge: "leads" },
      { href: "/admin/seo", label: "SEO & content", icon: Search },
      { href: "/admin/newsletter", label: "Newsletter", icon: Mail },
      { href: "/admin/app-config", label: "App settings", icon: SlidersHorizontal },
      { href: "/admin/settings", label: "Settings", icon: Settings },
    ],
  },
];

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

function NavList({ counts, onNavigate }: { counts: SidebarCounts; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-5">
      {GROUPS.map((g) => (
        <div key={g.title || "root"}>
          {g.title && <p className="mb-1.5 px-3 font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-white/35">{g.title}</p>}
          <ul className="flex flex-col gap-0.5">
            {g.items.map(({ href, label, icon: Icon, badge }) => {
              const on = isActive(pathname, href);
              const n = badge ? counts[badge] : 0;
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    className={cn(
                      "group flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition",
                      on ? "bg-white/10 text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)]" : "text-white/60 hover:bg-white/5 hover:text-white",
                    )}
                  >
                    <Icon className={cn("size-4 shrink-0", on ? "text-glow" : "text-white/45 group-hover:text-white/80")} />
                    <span className="flex-1">{label}</span>
                    {n > 0 && <span className="rounded-full bg-brand px-1.5 py-px text-[10px] font-bold text-white">{n}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Brand() {
  return (
    <Link href="/admin" className="flex items-center gap-2.5 px-2">
      <Mark className="size-9" />
      <span className="leading-tight">
        <span className="block font-display text-[16px] font-extrabold tracking-tight text-white">SKY BRAND</span>
        <span className="block font-mono text-[9px] uppercase tracking-[0.2em] text-glow">Staff console</span>
      </span>
    </Link>
  );
}

export function AdminSidebar({ counts }: { counts: SidebarCounts }) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col overflow-y-auto bg-night px-3 py-5 lg:flex">
      <div className="pointer-events-none absolute -left-20 top-40 size-60 rounded-full bg-brand/20 blur-[90px]" />
      <div className="relative">
        <Brand />
        <div className="mt-7">
          <NavList counts={counts} />
        </div>
      </div>
      <div className="relative mt-auto rounded-2xl border border-white/10 bg-white/5 p-3 text-[12px] text-white/60">
        <p className="font-semibold text-white">Need the storefront view?</p>
        <Link href="/" className="mt-1 inline-block text-glow hover:underline">
          Open Sky Brand →
        </Link>
      </div>
    </aside>
  );
}

export function AdminMobileNav({ counts }: { counts: SidebarCounts }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  const total = counts.docs + counts.messages + counts.leads + counts.meetings;
  return (
    <>
      <button onClick={() => setOpen(true)} className="relative grid size-10 place-items-center rounded-full hover:bg-mist lg:hidden" aria-label="Open menu">
        <Menu className="size-5" />
        {total > 0 && <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-brand ring-2 ring-white" />}
      </button>
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-[80] lg:hidden">
            <motion.div className="absolute inset-0 bg-ink/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.div
              className="absolute inset-y-0 left-0 flex w-[82%] max-w-[300px] flex-col overflow-y-auto bg-night px-3 pb-6 pt-safe"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 340, damping: 36 }}
            >
              <div className="flex items-center justify-between py-4">
                <Brand />
                <button onClick={() => setOpen(false)} className="grid size-9 place-items-center rounded-full text-white hover:bg-white/10" aria-label="Close menu">
                  <X className="size-5" />
                </button>
              </div>
              <NavList counts={counts} onNavigate={() => setOpen(false)} />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

export function InboxLink({ count }: { count: number }) {
  return (
    <Link href="/admin/messages" className="relative grid size-10 place-items-center rounded-full text-ink transition hover:bg-mist" aria-label={`Messages, ${count} unread`}>
      <Inbox className="size-5" />
      {count > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-brand px-1 text-[10px] font-bold text-white ring-2 ring-white">{count}</span>}
    </Link>
  );
}
