import "server-only";
import { cache } from "react";
import { listProducts } from "@/features/catalog/queries";
import { buildSections } from "./scoring";
import { courseCandidates, productCandidates, serviceCandidates, webinarCandidates, type Cand } from "./candidates";
import { getActiveHighlights, getRankSettings } from "./settings";
import { maybeRefreshStats } from "./stats";
import type { Kind, ListedItem, ListedSection, RankContext, RankItem, TierSection } from "./types";

export type TieredOptions = { kind: Kind; category?: number | null; state?: string | null; city?: string | null; limit?: number; slot?: string | string[] };

const DEFAULT_SLOT: Record<Kind, string | string[]> = { product: ["home_hero", "home_rail"], service: "home_rail", course: ["course_rail", "home_rail"], webinar: ["webinar_rail", "home_rail"] };

async function run(key: string): Promise<ListedSection[]> {
  const o = JSON.parse(key) as TieredOptions;
  void maybeRefreshStats();
  const [settings, highlights] = await Promise.all([getRankSettings(), getActiveHighlights()]);
  const slot = o.slot ?? (o.kind === "product" && o.category ? "category_top" : DEFAULT_SLOT[o.kind]);
  const ctx: RankContext = { slot, categoryId: o.category ?? null, state: o.state, city: o.city };

  let items: RankItem[];
  let cards = new Map<number, Cand["card"]>();
  if (o.kind === "product") items = await productCandidates({ categoryId: o.category });
  else {
    const cands = await (o.kind === "service" ? serviceCandidates() : o.kind === "course" ? courseCandidates() : webinarCandidates());
    items = cands.map((c) => c.item);
    cards = new Map(cands.map((c) => [c.item.id, c.card]));
  }
  const sections: TierSection[] = buildSections(items, highlights, ctx, settings, o.limit);

  const productIds = o.kind === "product" ? sections.flatMap((s) => s.items.map((t) => t.item.id)) : [];
  const products = productIds.length ? await listProducts({ ids: productIds, sort: "new", limit: productIds.length, includeHidden: false }) : [];
  const byId = new Map(products.map((p) => [p.id, p]));
  return sections.map((s) => ({
    key: s.key,
    title: s.title,
    blurb: s.blurb,
    items: s.items
      .map((t): ListedItem | null => {
        const base = { kind: t.item.kind, id: t.item.id, label: t.label, highlightId: t.highlightId, source: t.source };
        if (o.kind === "product") {
          const product = byId.get(t.item.id);
          return product ? { ...base, product } : null;
        }
        const card = cards.get(t.item.id);
        return card ? { ...base, card } : null;
      })
      .filter((x): x is ListedItem => x !== null),
  })).filter((s) => s.items.length > 0);
}

const cached = cache((key: string) => run(key));

/** Labelled sections in the fixed order set in /admin/visibility: ① promoted ② most viewed & used ③ top sellers ④ new sellers. */
export function getTieredListing(o: TieredOptions): Promise<ListedSection[]> {
  return cached(JSON.stringify({ kind: o.kind, category: o.category ?? null, state: o.state ?? null, city: o.city ?? null, limit: o.limit ?? null, slot: o.slot ?? null }));
}
