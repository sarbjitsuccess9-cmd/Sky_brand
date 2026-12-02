"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { IndianRupee, Loader2 } from "lucide-react";
import { LiquidSlider, LiquidToggle } from "@/components/ui/LiquidGlass";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Category page: liquid-glass "max price" slider + deals / bulk toggles. Writes ?max=, ?deals=1, ?b2b=1 and reloads the listing. */
export function CategoryQuickFilters({ maxPrice, className }: { maxPrice: number; className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const ceiling = Math.max(1000, Math.ceil(maxPrice / 500) * 500);
  const step = ceiling > 50000 ? 1000 : ceiling > 5000 ? 250 : 50;
  const initial = Number(sp.get("max")) || ceiling;
  const [max, setMax] = useState(Math.min(initial, ceiling));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const go = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(sp.toString());
    next.delete("page");
    for (const [k, v] of Object.entries(patch)) (v ? next.set(k, v) : next.delete(k));
    const q = next.toString();
    start(() => router.push(q ? `${pathname}?${q}` : pathname, { scroll: false }));
  };

  const onSlide = (v: number) => {
    setMax(v);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => go({ max: v >= ceiling ? undefined : String(v) }), 450);
  };
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  return (
    <div className={cn("flex flex-wrap items-center gap-x-8 gap-y-4 rounded-2xl border border-line bg-white p-4 sm:px-6", className)}>
      <div className="min-w-[260px] flex-1">
        <div className="mb-2 flex items-baseline justify-between text-[13px]">
          <span className="font-semibold">Budget</span>
          <span className="font-mono text-muted">{max >= ceiling ? "Any price" : `up to ${formatINR(max)}`}</span>
        </div>
        <LiquidSlider
          value={max}
          onChange={onSlide}
          min={step}
          max={ceiling}
          step={step}
          label="Maximum price"
          start={<IndianRupee className="size-4" />}
          end={<IndianRupee className="size-6" />}
          className="[--lq-checked:var(--color-brand)]"
        />
      </div>
      <div className="flex flex-wrap items-center gap-6">
        <label className="flex items-center gap-3 text-[14px] font-semibold">
          <LiquidToggle checked={sp.get("deals") === "1"} onChange={(on) => go({ deals: on ? "1" : undefined })} label="Deals only" className="[--lq-checked:var(--color-sale)]" />
          Deals only
        </label>
        <label className="flex items-center gap-3 text-[14px] font-semibold">
          <LiquidToggle checked={sp.get("b2b") === "1"} onChange={(on) => go({ b2b: on ? "1" : undefined })} label="Bulk & B2B pricing" />
          Bulk / B2B
        </label>
        {pending && <Loader2 className="size-4 animate-spin text-brand" aria-label="Updating" />}
      </div>
    </div>
  );
}
