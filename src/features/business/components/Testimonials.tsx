import { Quote, Star } from "lucide-react";
import { getRatingOverview, listTestimonials, type Placement } from "../testimonials";

/**
 * Real, consented testimonials (Admin → SEO & content → Testimonials). Renders NOTHING when there are none, so a new site shows no
 * invented praise. The overall rating line appears only when real reviews/testimonials reach the minimum count. Server component, no cookies:
 * safe inside cached (ISR) pages.
 */
export async function TestimonialsSection({ on, slug, title = "In their own words", className = "" }: { on: Placement; slug?: string; title?: string; className?: string }) {
  const [items, overview] = await Promise.all([listTestimonials(on, { slug, limit: 6 }), getRatingOverview()]);
  if (!items.length) return null;
  return (
    <section className={`wrap py-12 ${className}`} aria-labelledby={`testi-${on}`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-brand">Customer voices</p>
          <h2 id={`testi-${on}`} className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">{title}</h2>
        </div>
        {overview.show && (
          <p className="inline-flex items-center gap-2 rounded-full bg-mist px-4 py-2 text-[13px]">
            <Star className="size-4 fill-gold text-gold" />
            <b className="font-semibold">{overview.avg.toFixed(1)}</b>
            <span className="text-muted">from {overview.count.toLocaleString("en-IN")} real reviews</span>
          </p>
        )}
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {items.map((t) => (
          <figure key={t.id} className="flex flex-col rounded-3xl border border-line bg-white p-6 shadow-card">
            <Quote className="size-6 text-brand/40" aria-hidden />
            {t.rating ? (
              <div className="mt-3 flex gap-0.5" role="img" aria-label={`${t.rating} out of 5`}>
                {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={n <= t.rating! ? "size-4 fill-gold text-gold" : "size-4 text-line"} />)}
              </div>
            ) : null}
            <blockquote className="mt-3 flex-1 text-[15px] leading-relaxed">{t.quote}</blockquote>
            <figcaption className="mt-5 flex items-center gap-3 border-t border-line pt-4 text-[13px]">
              {t.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={t.photo} alt="" className="size-10 rounded-full object-cover" loading="lazy" />
              ) : (
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-50 font-display font-bold text-brand">{t.name.slice(0, 1).toUpperCase()}</span>
              )}
              <span>
                <b className="block font-semibold">{t.name}</b>
                <span className="text-muted">{[t.role_title, t.company].filter(Boolean).join(", ")}{t.city ? `${t.role_title || t.company ? " · " : ""}${t.city}` : ""}</span>
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
