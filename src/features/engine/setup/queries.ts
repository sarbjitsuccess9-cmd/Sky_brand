import "server-only";
import { one } from "@/lib/db";
import { listBusinessTypes } from "@/features/business/queries";
import type { SetupRows } from "./complete";

export async function loadSetupRows(uid: number): Promise<SetupRows> {
  const r = await one<Omit<SetupRows, "modules">>(
    `SELECT business_name, business_category, business_subcategory, business_preference, business_country, business_state, business_city, mobile, profile_image
     FROM eb_vendor_list WHERE id = ?`,
    [uid],
  );
  const m = await one<{ n: number }>("SELECT COUNT(*) AS n FROM user_modules WHERE user_id = ? AND is_active = 1", [uid]);
  return {
    business_name: r?.business_name ?? null,
    business_category: r?.business_category ?? null,
    business_subcategory: r?.business_subcategory ?? null,
    business_preference: r?.business_preference ?? null,
    business_country: r?.business_country ?? null,
    business_state: r?.business_state ?? null,
    business_city: r?.business_city ?? null,
    mobile: r?.mobile ?? null,
    profile_image: r?.profile_image ?? null,
    modules: Number(m?.n ?? 0),
  };
}

export type TypeChoice = { slug: string; name: string; sector: string; tagline: string | null; image: string };

export async function typeChoices(): Promise<(TypeChoice & { keywords: string })[]> {
  const all = await listBusinessTypes();
  return all.map((t) => ({ slug: t.slug, name: t.name, sector: t.sector_name, tagline: t.tagline, image: t.image, keywords: `${t.keywords ?? ""}` }));
}

/** Smart suggestions: the business types whose name / keywords / tagline best match the words of the idea. */
export async function suggestTypeSlugs(idea: string, limit = 6): Promise<string[]> {
  const words = [...new Set(idea.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !["the", "and", "for", "with", "that", "want", "business", "sell", "selling", "start"].includes(w)))];
  if (!words.length) return [];
  const all = await typeChoices();
  return all
    .map((t) => {
      const name = t.name.toLowerCase();
      const kw = t.keywords.toLowerCase();
      const rest = `${t.tagline ?? ""} ${t.sector}`.toLowerCase();
      const score = words.reduce((s, w) => s + (name.includes(w) ? 3 : 0) + (kw.includes(w) ? 2 : 0) + (rest.includes(w) ? 1 : 0), 0);
      return { slug: t.slug, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.slug);
}
