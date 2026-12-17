import "server-only";
import { cache } from "react";
import { one, query } from "@/lib/db";
import { memo } from "@/lib/memo";

// Testimonials framework — REAL ONLY.
//  * A testimonial is shown only when status = 'published' AND consent_given = 1 (staff record how/when consent was given).
//  * The overall rating is computed from real data only: verified product reviews (product_reviews + sky_reviews) and consented
//    testimonials that carry a star rating. It is shown only above a minimum review count (sky_content_settings.rating_min_count, default 10).
//  * Nothing is invented: with no rows, the sections render nothing.

export type Placement = "home" | "you" | "business" | "store";
export type Testimonial = { id: number; name: string; role_title: string | null; company: string | null; city: string | null; quote: string; rating: number | null; photo: string | null; audience: string };

export const listTestimonials = cache(async (on: Placement, opts: { slug?: string; limit?: number } = {}): Promise<Testimonial[]> => {
  try {
    return await memo(`testimonials:${on}:${opts.slug ?? ""}:${opts.limit ?? 6}`, 60_000, () =>
      query<Testimonial>(
        `SELECT id, name, role_title, company, city, quote, rating, photo, audience FROM sky_testimonials
         WHERE status = 'published' AND consent_given = 1 AND FIND_IN_SET(?, show_on) > 0 AND (business_slug IS NULL OR business_slug = '' OR business_slug = ?)
         ORDER BY (business_slug = ?) DESC, sort_order, id DESC LIMIT ?`,
        [on, opts.slug ?? "", opts.slug ?? "", opts.limit ?? 6],
      ), ["sky_testimonials"]);
  } catch {
    return []; // table not migrated yet
  }
});

export type RatingOverview = { avg: number; count: number; show: boolean; min: number };

/** Overall rating from real reviews and consented, rated testimonials only. `show` is false below the minimum count — never display the number then. */
export const getRatingOverview = cache(async (): Promise<RatingOverview> => {
  try {
    return await memo("testimonials:overview", 120_000, async () => {
      const min = Math.max(1, Number((await one<{ v: string }>("SELECT v FROM sky_content_settings WHERE k = 'rating_min_count'"))?.v) || 10);
      const r = await one<{ n: number; s: number | null }>(
        `SELECT COUNT(*) AS n, SUM(x.r) AS s FROM (
           SELECT rating AS r FROM product_reviews WHERE status = 1
           UNION ALL SELECT rating FROM sky_reviews WHERE status = 'published' AND target_type = 'product'
           UNION ALL SELECT rating FROM sky_testimonials WHERE status = 'published' AND consent_given = 1 AND rating BETWEEN 1 AND 5
         ) x`,
      );
      const count = Number(r?.n ?? 0);
      const avg = count ? Number(r?.s ?? 0) / count : 0;
      return { avg: Math.round(avg * 10) / 10, count, show: count >= min, min };
    }, ["sky_testimonials", "product_reviews", "sky_reviews"]);
  } catch {
    return { avg: 0, count: 0, show: false, min: 10 };
  }
});

export type AdminTestimonial = Testimonial & { source: string; consent_given: number; consent_at: string | null; consent_note: string | null; show_on: string; business_slug: string | null; status: string; sort_order: number; review_ref_type: string | null; review_ref_id: number | null };
export async function listAllTestimonials(): Promise<AdminTestimonial[]> {
  return query<AdminTestimonial>("SELECT id, name, role_title, company, city, quote, rating, photo, audience, source, consent_given, consent_at, consent_note, show_on, business_slug, status, sort_order, review_ref_type, review_ref_id FROM sky_testimonials ORDER BY status = 'published' DESC, sort_order, id DESC LIMIT 300");
}
