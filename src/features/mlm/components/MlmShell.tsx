"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Briefcase, GitFork, Share2, Store, HeadphonesIcon, Home, Landmark, LogOut, Package, ShoppingBag, UserRound, Users, Wallet } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { logoutAction } from "@/features/auth/actions";
import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/network", label: "Home", icon: Home },
  { href: "/network/tree", label: "My network", icon: GitFork },
  { href: "/network/team", label: "Team & states", icon: Users },
  { href: "/network/share", label: "Share & earn", icon: Share2 },
  { href: "/network/shop", label: "Shop", icon: ShoppingBag },
  { href: "/network/services", label: "Services", icon: Briefcase },
  { href: "/network/franchise", label: "Franchise", icon: Store },
  { href: "/network/orders", label: "Orders", icon: Package },
  { href: "/network/wallet", label: "Wallet", icon: Wallet },
  { href: "/network/support", label: "Support", icon: HeadphonesIcon },
  { href: "/network/funding", label: "Funding & loans", icon: Landmark },
];
const byHref = (h: string) => NAV.find((n) => n.href === h)!;
const TABS = ["/network", "/network/tree", "/network/shop", "/network/wallet", "/network/funding"].map(byHref); // Support stays in the top bar; Funding gets a phone tab

const on = (path: string, href: string) => (href === "/network" ? path === href : path === href || path.startsWith(`${href}/`));

/** Frame for MLM members: dark glass top bar with section tabs, bottom tab bar on phones. */
export function MlmShell({ name, code, avatar, children }: { name: string; code: string; avatar?: string | null; children: React.ReactNode }) {
  const path = usePathname();
  return (
    <div className="min-h-dvh bg-[#060a14] text-white">
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-40 top-0 size-[520px] rounded-full bg-brand/20 blur-[140px]" />
        <div className="absolute -right-40 top-1/3 size-[460px] rounded-full bg-glow/10 blur-[140px]" />
        <div className="grid-lines absolute inset-0 opacity-[0.15]" />
      </div>
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#060a14]/80 pt-safe backdrop-blur-xl">
        <div className="wrap flex h-16 items-center gap-3">
          <Logo href="/" compact />
          <span className="rounded-full bg-gradient-to-r from-brand to-glow px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em]">Network</span>
          <nav className="no-scrollbar ml-4 hidden flex-1 items-center gap-1 overflow-x-auto lg:flex">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className={cn(
                  "flex h-9 shrink-0 items-center gap-2 rounded-full px-3.5 text-[13px] font-semibold transition",
                  on(path, n.href) ? "bg-white text-ink" : "text-white/65 hover:bg-white/10 hover:text-white",
                )}
              >
                <n.icon className="size-4" /> {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <NotificationBell inboxHref="/network/notifications" tone="dark" />
            <Link href="/network/profile" className="hidden h-10 items-center gap-2 rounded-full pl-1 pr-3 text-[13px] font-semibold hover:bg-white/10 sm:flex">
              <span className="grid size-8 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-brand to-glow text-[12px] font-bold">{avatar ? <img src={avatar} alt="" className="size-full object-cover" /> : name.slice(0, 1).toUpperCase()}</span>
              <span className="max-w-32 truncate">{name}</span>
              <span className="font-mono text-[11px] text-white/45">{code}</span>
            </Link>
            <Link href="/network/profile" className="grid size-10 place-items-center rounded-full hover:bg-white/10 sm:hidden" aria-label="Profile">
              <UserRound className="size-5" />
            </Link>
            <form action={logoutAction}>
              <button className="grid size-10 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white" aria-label="Sign out">
                <LogOut className="size-4" />
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="wrap relative pb-28 pt-5 sm:pt-7">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-white/10 bg-[#060a14]/90 pb-safe backdrop-blur-xl lg:hidden" aria-label="Network">
        {TABS.map((n) => (
          <Link key={n.href} href={n.href} className={cn("flex flex-col items-center gap-1 py-2.5 text-[10.5px] font-semibold", on(path, n.href) ? "text-glow" : "text-white/55")}>
            <n.icon className="size-5" /> {n.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
