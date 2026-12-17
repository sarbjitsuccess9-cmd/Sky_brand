"use client";

import Link from "next/link";
import { ArrowRight, Boxes, Lightbulb, Store } from "lucide-react";
import { useIntent } from "../IntentProvider";
import type { IntentId } from "../types";

const HINTS: Partial<Record<IntentId, { text: string; href: string; cta: string; icon: typeof Boxes }>> = {
  b2b: { text: "Buying in bulk? Wholesale packs with minimum order quantities live here.", href: "/shop?b2b=1", cta: "Show bulk products", icon: Boxes },
  start: { text: "Looking to start something? Compare ideas by budget before you buy stock.", href: "/ideas", cta: "Browse business ideas", icon: Lightbulb },
  ideas: { text: "Looking for a business to start? Browse ideas by budget and style of work.", href: "/ideas", cta: "Browse ideas", icon: Lightbulb },
  seller: { text: "Want to sell here too? Open a seller account in minutes.", href: "/signup?as=retailer", cta: "Become a seller", icon: Store },
};

/** A one-line nudge on the shop listing for visitors whose intent isn't "shop for myself". Client island: the cached/dynamic HTML stays identical for everyone. */
export function ShopHint({ bulkView }: { bulkView?: boolean }) {
  const { intent } = useIntent();
  const h = intent ? HINTS[intent] : undefined;
  if (!h || (intent === "b2b" && bulkView)) return null;
  const I = h.icon;
  return (
    <div className="wrap pt-4">
      <Link href={h.href} className="group flex items-center gap-3 rounded-2xl border border-brand/15 bg-brand-50 px-4 py-3 text-[14px] text-ink transition hover:border-brand/40">
        <I className="size-5 shrink-0 text-brand" />
        <span className="flex-1">{h.text}</span>
        <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-brand">{h.cta} <ArrowRight className="size-4 transition group-hover:translate-x-1" /></span>
      </Link>
    </div>
  );
}
