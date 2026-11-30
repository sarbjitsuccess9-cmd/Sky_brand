"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowUpDown, LayoutGrid, Loader2, SlidersHorizontal } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { SORTS } from "../params";

/** Result count + sort dropdown + "Filters" bottom sheet on phones. */
export function ShopToolbar({ total, filters, activeCount }: { total: number; filters: React.ReactNode; activeCount: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const sort = sp.get("sort") ?? "popular";

  const setSort = (v: string) => {
    const next = new URLSearchParams(sp.toString());
    if (v === "popular") next.delete("sort");
    else next.set("sort", v);
    next.delete("page");
    start(() => router.push(`${pathname}${next.toString() ? `?${next}` : ""}`, { scroll: false }));
  };

  return (
    <div className="mb-5 flex items-center justify-between gap-3">
      <p className="flex items-center gap-2 text-[13px] text-muted">
        <LayoutGrid className="hidden size-4 sm:block" />
        <span>
          <b className="font-semibold text-ink">{total.toLocaleString("en-IN")}</b> {total === 1 ? "product" : "products"}
        </span>
        {pending && <Loader2 className="size-4 animate-spin text-brand" />}
      </p>
      <div className="flex items-center gap-2">
        <button
          onClick={() => setOpen(true)}
          className="relative flex h-10 items-center gap-2 rounded-full border border-line bg-white px-4 text-[13px] font-semibold lg:hidden"
        >
          <SlidersHorizontal className="size-4" /> Filters
          {activeCount > 0 && <span className="grid size-5 place-items-center rounded-full bg-brand text-[10px] text-white">{activeCount}</span>}
        </button>
        <label className="relative flex h-10 items-center gap-2 rounded-full border border-line bg-white pl-3.5 pr-2 text-[13px] font-semibold transition focus-within:border-brand">
          <ArrowUpDown className="size-4 text-muted" />
          <span className="sr-only">Sort by</span>
          <select value={sort} onChange={(e) => setSort(e.target.value)} className="h-full cursor-pointer bg-transparent pr-1 outline-none">
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title="Filters">
        <div className="p-5" onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}>
          {filters}
        </div>
      </Sheet>
    </div>
  );
}
