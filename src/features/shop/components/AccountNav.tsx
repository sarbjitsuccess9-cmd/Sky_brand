"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Heart, LifeBuoy, Package, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/account", label: "Orders", icon: Package, match: (p: string) => p === "/account" || p.startsWith("/account/orders") },
  { href: "/account/wishlist", label: "Wishlist", icon: Heart, match: (p: string) => p.startsWith("/account/wishlist") },
  { href: "/account/notifications", label: "Inbox", icon: Bell, match: (p: string) => p.startsWith("/account/notifications") || p.startsWith("/account/messages") },
  { href: "/account/profile", label: "Profile", icon: UserRound, match: (p: string) => p.startsWith("/account/profile") },
  { href: "/support", label: "Help", icon: LifeBuoy, match: () => false },
];

export function AccountNav() {
  const pathname = usePathname();
  return (
    <nav className="no-scrollbar flex gap-2 overflow-x-auto" aria-label="Account">
      {TABS.map(({ href, label, icon: Icon, match }) => {
        const on = match(pathname);
        return (
          <Link
            key={href}
            href={href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold transition",
              on ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink hover:ring-ink/30",
            )}
          >
            <Icon className="size-4" /> {label}
          </Link>
        );
      })}
    </nav>
  );
}
