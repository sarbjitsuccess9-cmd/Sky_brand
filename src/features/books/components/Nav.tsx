import Link from "next/link";
import { cn } from "@/lib/utils";

export type NavItem = { key: string; label: string; href: string };
export function BooksNav({ items, active }: { items: NavItem[]; active: string }) {
  return (
    <nav aria-label="Books sections" className="books-noprint no-scrollbar mb-5 flex gap-1.5 overflow-x-auto pb-1">
      {items.map((t) => (
        <Link key={t.key} href={t.href} className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition", active === t.key ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink")}>{t.label}</Link>
      ))}
    </nav>
  );
}
