"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  BadgePercent, BookOpen, Boxes, Briefcase, CalendarClock, FileCheck2, Flag, FolderTree, GraduationCap, Headset, History, Image as ImageIcon, Inbox, KeyRound, Landmark,
  LayoutDashboard, LineChart, Mail, Megaphone, Menu, MessageSquare, Network, Package, Receipt, Search, Settings, ShieldCheck, ShoppingCart, SlidersHorizontal, Tags, UserCog, UserRoundCheck,
  Users, Video, X, Zap,
} from "lucide-react";
import { Wordmark } from "@/components/layout/Logo";
import { cn } from "@/lib/utils";
import type { NavBadge } from "../modules";

type Icon = React.ComponentType<{ className?: string }>;
const ICONS: Record<string, Icon> = {
  dashboard: LayoutDashboard, users: Users, calendar: CalendarClock, expert: UserRoundCheck, shield: ShieldCheck, network: Network, video: Video, staff: UserCog, roles: KeyRound,
  cart: ShoppingCart, package: Package, folder: FolderTree, image: ImageIcon, percent: BadgePercent, tags: Tags, receipt: Receipt, bank: Landmark, briefcase: Briefcase,
  filecheck: FileCheck2, megaphone: Megaphone, search: Search, grad: GraduationCap, book: BookOpen, headset: Headset, message: MessageSquare, mail: Mail, boxes: Boxes,
  sliders: SlidersHorizontal, settings: Settings, flag: Flag, audit: History, chart: LineChart, bolt: Zap,
};
export const navIcon = (name: string): Icon => ICONS[name] ?? LayoutDashboard;

export type NavGroupData = { title: string; items: { href: string; label: string; icon: string; badge?: NavBadge }[] };
export type NavCounts = Record<NavBadge, number>;

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

function NavList({ groups, counts, onNavigate }: { groups: NavGroupData[]; counts: NavCounts; onNavigate?: () => void }) {
  const pathname = usePathname();
  // longest matching href wins, so /admin/messages-audit does not also light up /admin/messages
  const all = groups.flatMap((g) => g.items.map((i) => i.href));
  const activeHref = all.filter((h) => isActive(pathname, h)).sort((a, b) => b.length - a.length)[0];
  return (
    <nav className="flex flex-col gap-5" aria-label="Admin sections">
      {groups.map((g) => (
        <div key={g.title || "root"}>
          {g.title && <p className="mb-1.5 px-3 font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-white/35">{g.title}</p>}
          <ul className="flex flex-col gap-0.5">
            {g.items.map(({ href, label, icon, badge }) => {
              const Icon = navIcon(icon);
              const on = href === activeHref;
              const n = badge ? counts[badge] : 0;
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={on ? "page" : undefined}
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
    <Link href="/admin" className="flex flex-col px-2" aria-label="Sky-brand staff console">
      <Wordmark dark className="text-[32px] sm:text-[32px]" />
      <span className="mt-0.5 block font-mono text-[9px] uppercase tracking-[0.22em] text-glow">Staff console</span>
    </Link>
  );
}

function RoleCard({ name, role }: { name: string; role: string }) {
  return (
    <Link href="/admin/account" className="relative mt-auto block rounded-2xl border border-white/10 bg-white/5 p-3 text-[12px] text-white/60 transition hover:bg-white/10">
      <p className="truncate font-semibold text-white">{name}</p>
      <p className="mt-0.5 truncate text-white/55">{role} · My account →</p>
    </Link>
  );
}

export function AdminSidebar({ groups, counts, me }: { groups: NavGroupData[]; counts: NavCounts; me: { name: string; role: string } }) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col overflow-y-auto bg-night px-3 py-5 lg:flex">
      <div className="pointer-events-none absolute -left-20 top-40 size-60 rounded-full bg-brand/20 blur-[90px]" />
      <div className="relative">
        <Brand />
        <div className="mt-7">
          <NavList groups={groups} counts={counts} />
        </div>
      </div>
      <div className="relative mt-6 flex flex-col">
        <RoleCard name={me.name} role={me.role} />
      </div>
    </aside>
  );
}

export function AdminMobileNav({ groups, counts, me }: { groups: NavGroupData[]; counts: NavCounts; me: { name: string; role: string } }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => setMounted(true), []);
  const total = counts.docs + counts.messages + counts.leads + counts.meetings;
  return (
    <>
      <button onClick={() => setOpen(true)} className="relative grid size-10 shrink-0 place-items-center rounded-full hover:bg-mist lg:hidden" aria-label="Open menu">
        <Menu className="size-5" />
        {total > 0 && <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-brand ring-2 ring-white" />}
      </button>
      {/* Portalled to <body>: the sticky header's backdrop-blur would otherwise become the containing block of this fixed layer. */}
      {mounted && createPortal(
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
              <NavList groups={groups} counts={counts} onNavigate={() => setOpen(false)} />
              <div className="mt-6 flex flex-col">
                <RoleCard name={me.name} role={me.role} />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>,
      document.body)}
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
