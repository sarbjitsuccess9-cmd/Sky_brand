"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ProductCard } from "@/features/catalog/components/ProductCard";
import type { ProductCardData } from "@/features/catalog/queries";
import { useIntent } from "../IntentProvider";
import { Kicker } from "@/components/ui/Editorial";

/** "More from what you were looking at": category ids from this browser's own history → a public, cacheable list. Renders nothing for new visitors. */
export function ContinueRow() {
  const { cats } = useIntent();
  const key = cats.slice(0, 3).join(",");
  const [items, setItems] = useState<{ key: string; list: ProductCardData[] } | null>(null);
  useEffect(() => {
    if (!key) return;
    let live = true;
    fetch(`/api/intent/recs?c=${key}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { products: ProductCardData[] } | null) => live && j && setItems({ key, list: j.products }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [key]);
  if (!key || !items || items.key !== key || !items.list.length) return null;
  return (
    <section className="wrap" aria-label="More of what you were looking at">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <Kicker>Pick up where you left off</Kicker>
          <h2 className="mag-title mt-3 !text-[clamp(24px,3vw,36px)]">More of what you were <span className="mag-accent">looking at</span></h2>
        </div>
        <Link href={`/shop/category/${cats[0]}`} className="shrink-0 text-sm font-semibold text-brand hover:underline">View category →</Link>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 lg:gap-4">
        {items.list.slice(0, 6).map((p, i) => (
          <div key={p.id} className={i > 3 ? "max-sm:hidden" : undefined}>
            <ProductCard p={p} />
          </div>
        ))}
      </div>
    </section>
  );
}
