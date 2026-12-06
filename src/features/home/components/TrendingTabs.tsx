"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Tabs } from "@/components/ui/Interactive";
import { ProductCard } from "@/features/catalog/components/ProductCard";
import type { ProductCardData } from "@/features/catalog/queries";
import { Promoted } from "@/features/visibility/components/Promoted";

/** Popular products with quick category filters (client-side over one query). */
export function TrendingTabs({ products }: { products: ProductCardData[] }) {
  const tabs = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) if (p.category_name) counts.set(p.category_name, (counts.get(p.category_name) ?? 0) + 1);
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c]) => c);
    return [{ value: "all", label: "All" }, ...top.map((c) => ({ value: c, label: c }))];
  }, [products]);
  const [tab, setTab] = useState("all");
  const list = (tab === "all" ? products : products.filter((p) => p.category_name === tab)).slice(0, 12);
  return (
    <div>
      <Tabs tabs={tabs} value={tab} onChange={setTab} className="mb-5" />
      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4 xl:grid-cols-6 max-sm:[&>*:nth-child(n+7)]:hidden">
          {list.map((p) => (
            <Promoted key={p.id} label={p.promo?.label} highlightId={p.promo?.hid}>
              <ProductCard p={p} />
            </Promoted>
          ))}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
