"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { PRO_NAV } from "../types";

/** Scrollable tab bar of the partner panel (works at 390px: swipe sideways inside the bar, the page never scrolls sideways). */
export function ProNav({ counts }: { counts?: Record<string, number> }) {
  const path = usePathname();
  return (
    <nav aria-label="Partner desk" className="no-scrollbar -mx-4 mb-5 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      {PRO_NAV.map((n) => {
        const on = n.href === "/pro" ? path === "/pro" : path === n.href || path.startsWith(`${n.href}/`);
        const c = counts?.[n.href];
        return (
          <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined}
            className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-semibold transition", on ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink")}>
            {n.label}
            {c ? <span className={cn("rounded-full px-1.5 text-[11px]", on ? "bg-white/20" : "bg-brand text-white")}>{c}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
