"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/creator", label: "Campaigns" },
  { href: "/creator/earnings", label: "Earnings" },
  { href: "/creator/profile", label: "Profile & rates" },
];
export function CreatorNav({ badge }: { badge: number }) {
  const path = usePathname();
  return (
    <nav className="no-scrollbar -mx-4 mb-6 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0" aria-label="Creator dashboard">
      {TABS.map((t) => {
        const on = t.href === "/creator" ? path === "/creator" || path.startsWith("/creator/campaigns") : path.startsWith(t.href);
        return (
          <Link key={t.href} href={t.href} className={cn("relative whitespace-nowrap px-4 py-3 text-[14px] font-semibold transition", on ? "text-brand" : "text-muted hover:text-ink")}>
            {t.label}
            {t.href === "/creator" && badge > 0 && <span className="ml-1.5 rounded-full bg-sale px-1.5 py-0.5 text-[10.5px] font-bold text-white">{badge}</span>}
            {on && <motion.span layoutId="creator-tab" className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-brand" />}
          </Link>
        );
      })}
    </nav>
  );
}
