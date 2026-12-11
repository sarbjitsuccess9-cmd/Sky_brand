"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bell, ChevronRight, Eye } from "lucide-react";
import { cn } from "@/lib/utils";
import { ADMIN_NAV } from "../modules";

const title = (s: string) => s.replace(/[-_]/g, " ").replace(/^\w/, (c) => c.toUpperCase());

/** Admin › Orders › #42 — built from the path, labelled from the sidebar catalogue. */
export function Breadcrumbs() {
  const pathname = usePathname();
  const parts = pathname.split("/").filter(Boolean).slice(1); // drop "admin"
  if (!parts.length) return null;
  const crumbs: { label: string; href: string }[] = [];
  let acc = "/admin";
  for (const p of parts) {
    acc += `/${p}`;
    const nav = ADMIN_NAV.find((n) => n.href === acc);
    crumbs.push({ href: acc, label: nav?.label ?? (/^\d+$/.test(p) ? `#${p}` : title(decodeURIComponent(p))) });
  }
  return (
    <nav aria-label="Breadcrumb" className="mb-3 flex min-w-0 items-center gap-1 overflow-x-auto whitespace-nowrap text-[12px] text-muted no-scrollbar">
      <Link href="/admin" className="hover:text-ink">Admin</Link>
      {crumbs.map((c, i) => (
        <span key={c.href} className="flex items-center gap-1">
          <ChevronRight className="size-3 text-faint" />
          {i === crumbs.length - 1 ? <span aria-current="page" className="font-semibold text-ink">{c.label}</span> : <Link href={c.href} className="hover:text-ink">{c.label}</Link>}
        </span>
      ))}
    </nav>
  );
}

/** Shown when the staff member can look at a page but not change it. `modules` maps a path prefix to whether editing is allowed. */
export function ReadOnlyBanner({ rules }: { rules: { prefix: string; label: string }[] }) {
  const pathname = usePathname();
  const hit = rules.filter((r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`)).sort((a, b) => b.prefix.length - a.prefix.length)[0];
  if (!hit) return null;
  return (
    <div role="status" className="mb-4 flex items-start gap-2.5 rounded-xl border border-warn/30 bg-warn/5 px-3.5 py-2.5 text-[13px] text-ink">
      <Eye className="mt-0.5 size-4 shrink-0 text-warn" />
      <p><span className="font-semibold">View only.</span> You can look at {hit.label} but not change it. Ask an Owner if you need edit access.</p>
    </div>
  );
}

export type BellItem = { label: string; count: number; href: string };
/** Needs-attention bell. Counts come from the server (filtered by permission); NT's inbox can add items here later. */
export function NotificationBell({ items }: { items: BellItem[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const on = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", on);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", on); document.removeEventListener("keydown", esc); };
  }, [open]);
  const total = items.reduce((a, i) => a + i.count, 0);
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="relative grid size-10 place-items-center rounded-full text-ink transition hover:bg-mist" aria-label={`Needs attention, ${total} items`} aria-expanded={open}>
        <Bell className="size-5" />
        {total > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-sale px-1 text-[10px] font-bold text-white ring-2 ring-white">{total > 99 ? "99+" : total}</span>}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-50 w-[min(320px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-line bg-white shadow-lift">
          <p className="border-b border-line px-4 py-3 text-sm font-semibold">Needs your attention</p>
          <ul className="max-h-[60vh] divide-y divide-line overflow-y-auto">
            {items.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted">Nothing is waiting. Nice.</li>}
            {items.map((i) => (
              <li key={i.label}>
                <Link href={i.href} className="flex items-center gap-3 px-4 py-2.5 text-[13px] transition hover:bg-mist">
                  <span className={cn("grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-[11px] font-bold", i.count > 0 ? "bg-warn/15 text-warn" : "bg-mist text-faint")}>{i.count}</span>
                  <span className="flex-1">{i.label}</span>
                  <ChevronRight className="size-3.5 text-faint" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
