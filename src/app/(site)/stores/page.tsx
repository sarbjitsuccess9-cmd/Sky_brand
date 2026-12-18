import type { Metadata } from "next";
import { buildMetadata, isFilteredListing } from "@/features/seo/metadata";
import { AdSlot } from "@/features/ads/components/AdSlot";
import Link from "next/link";
import { ArrowRight, LayoutTemplate, MapPin, Package, Search, Star } from "lucide-react";
import { listLiveStores, listTemplates } from "@/features/storefront/queries";
import { themeFor } from "@/features/storefront/theme";
import { Img } from "@/components/ui/Bits";
import { cn } from "@/lib/utils";
import { SampleStoresStrip } from "@/features/business/components/SampleStores";

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const filtered = isFilteredListing((await searchParams) as Record<string, string>);
  return buildMetadata({ title: "Stores on Sky Brand: live storefronts and designs", description: "Browse every live storefront built with the Sky Brand Business Engine, and the ready-made store designs you can launch your own brand with in an afternoon.", path: "/stores", kicker: "Stores", noindex: filtered });
}

type Props = { searchParams: Promise<{ q?: string; design?: string; city?: string }> };

// /stores — directory of live storefronts (user_websites) + the template gallery (website_templates).
export default async function StoresPage({ searchParams }: Props) {
  const sp = await searchParams;
  const q = sp.q?.trim().slice(0, 60) ?? "";
  const [all, templates] = await Promise.all([listLiveStores(), listTemplates()]);
  const cities = Array.from(new Set(all.map((s) => s.city).filter(Boolean) as string[])).sort();
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const stores = all.filter(
    (s) =>
      (!sp.design || s.template === sp.design) &&
      (!sp.city || s.city === sp.city) &&
      words.every((w) => `${s.name} ${s.headline} ${s.tagline} ${s.category ?? ""} ${s.city ?? ""}`.toLowerCase().includes(w)),
  );
  const tName = new Map(templates.map((t) => [t.slug, t.name]));
  const href = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { q: q || undefined, design: sp.design, city: sp.city, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/stores?${s}` : "/stores";
  };

  return (
    <>
      <section className="relative isolate overflow-hidden bg-night text-white">
        <div className="grid-lines-dark absolute inset-0 -z-10 opacity-40" />
        <div className="absolute right-0 top-0 -z-10 size-[520px] rounded-full bg-glow/25 blur-[140px]" />
        <div className="wrap py-10 sm:py-14">
          <p className="eyebrow text-glow">{all.length} live stores · {templates.length} designs</p>
          <h1 className="mt-3 max-w-3xl font-display text-4xl font-extrabold leading-[0.95] tracking-[-0.035em] sm:text-6xl">
            Stores built by founders — <span className="font-serif font-normal italic text-gradient">yours could be next.</span>
          </h1>
          <form action="/stores" className="mt-6 flex max-w-xl items-center gap-2 rounded-full bg-white p-1.5 pl-5 text-ink">
            <Search className="size-4 text-faint" />
            <input name="q" defaultValue={q} placeholder="Search stores, cities, categories…" className="h-10 flex-1 bg-transparent text-[15px] outline-none" aria-label="Search stores" />
            {sp.design && <input type="hidden" name="design" value={sp.design} />}
            {sp.city && <input type="hidden" name="city" value={sp.city} />}
            <button className="h-10 rounded-full bg-brand px-5 text-[14px] font-semibold text-white">Search</button>
          </form>
        </div>
      </section>

      {/* Filters */}
      <nav className="wrap no-scrollbar flex gap-2 overflow-x-auto py-4" aria-label="Filter by design">
        <Link href={href({ design: undefined })} className={cn("shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold", !sp.design ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink")}>
          All designs
        </Link>
        {templates.map((t) => (
          <Link key={t.slug} href={href({ design: t.slug })} className={cn("shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold", sp.design === t.slug ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink")}>
            {t.name}
          </Link>
        ))}
        {cities.length > 1 && <span className="mx-1 w-px shrink-0 bg-line" />}
        {cities.length > 1 &&
          cities.map((c) => (
            <Link key={c} href={href({ city: sp.city === c ? undefined : c })} className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-4 py-2 text-[13px] font-semibold", sp.city === c ? "bg-brand text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink")}>
              <MapPin className="size-3.5" /> {c}
            </Link>
          ))}
      </nav>
      <AdSlot slot="store_directory" className="wrap mt-6" />

      {/* Stores */}
      <section className="wrap pb-10">
        {stores.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {stores.map((s) => {
              const theme = themeFor(s.template, templates.find((t) => t.slug === s.template)?.config);
              return (
                <Link key={s.slug} href={`/store/${s.slug}`} className="group overflow-hidden rounded-2xl border border-line bg-white transition hover:-translate-y-1 hover:shadow-lift">
                  <div className="relative aspect-[16/10] overflow-hidden" style={{ background: theme.bg }}>
                    <Img src={s.heroImage} alt="" className="size-full transition duration-700 group-hover:scale-105" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                    <span className="absolute left-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-bold" style={{ background: theme.accent, color: theme.onAccent }}>
                      {tName.get(s.template) ?? s.template}
                    </span>
                    {s.featured && <span className="absolute right-3 top-3 rounded-full bg-gold px-2.5 py-1 text-[11px] font-bold text-ink">Featured</span>}
                    <p className="absolute inset-x-3 bottom-3 line-clamp-2 font-display text-lg font-bold leading-tight text-white">{s.headline}</p>
                  </div>
                  <div className="flex items-center gap-3 p-3.5">
                    <Img src={s.logo ?? s.heroImage} alt="" className="size-11 rounded-xl" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{s.name}</p>
                      <p className="flex items-center gap-2 truncate text-[12px] text-muted">
                        {s.city && <span className="inline-flex items-center gap-0.5"><MapPin className="size-3" />{s.city}</span>}
                        <span className="inline-flex items-center gap-0.5"><Package className="size-3" />{s.products}</span>
                        {s.rating > 0 && <span className="inline-flex items-center gap-0.5"><Star className="size-3 fill-gold text-gold" />{s.rating.toFixed(1)}</span>}
                      </p>
                    </div>
                    <ArrowRight className="size-4 text-faint transition group-hover:translate-x-1 group-hover:text-ink" />
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="rounded-3xl border border-dashed border-line bg-mist/60 p-10 text-center">
            <p className="font-display text-2xl font-bold">No store matches yet — be the first.</p>
            <Link href="/start" className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-brand px-5 text-[14px] font-semibold text-white shadow-glow">
              Build my store <ArrowRight className="size-4" />
            </Link>
          </div>
        )}
      </section>

      {/* Designs */}
      <section className="bg-mist py-12">
        <div className="wrap">
          <p className="eyebrow text-brand">Designs</p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">Pick a look. Switch any time.</h2>
          <p className="mt-2 max-w-xl text-[15px] text-muted">Every design comes with payments, WhatsApp, GST invoices and drag-and-drop sections. The Business Engine picks the best one for your business type.</p>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {templates.map((t) => {
              const theme = themeFor(t.slug, t.config);
              const live = all.filter((s) => s.template === t.slug).length;
              return (
                <div key={t.slug} className="group overflow-hidden rounded-2xl border border-line bg-white">
                  <div className="relative aspect-[4/5] overflow-hidden" style={{ background: theme.bg, color: theme.ink }}>
                    <Img src={t.preview_image ?? ""} alt="" className="absolute inset-x-3 top-10 h-[55%] w-[calc(100%-24px)] rounded-lg transition duration-700 group-hover:scale-105" />
                    <div className="absolute inset-x-3 top-3 flex items-center gap-1.5">
                      <span className="size-2 rounded-full" style={{ background: theme.accent }} />
                      <span className="h-1.5 w-12 rounded-full opacity-30" style={{ background: theme.ink }} />
                    </div>
                    <div className="absolute inset-x-3 bottom-3">
                      <p className={cn("text-xl leading-none", theme.headingClass)}>{t.name}</p>
                      <span className="mt-2 inline-block rounded-full px-3 py-1 text-[11px] font-bold" style={{ background: theme.accent, color: theme.onAccent }}>
                        {t.category ?? "general"}
                      </span>
                    </div>
                  </div>
                  <div className="p-3">
                    <p className="line-clamp-2 text-[12px] text-muted">{t.description}</p>
                    <div className="mt-2 flex items-center justify-between text-[12px]">
                      {live ? <Link href={href({ design: t.slug })} className="font-semibold text-brand hover:underline">{live} live</Link> : <span className="text-faint">New</span>}
                      {t.is_premium === 1 && <span className="font-semibold text-gold">Premium</span>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <Link href="/start" className="mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-ink px-6 text-[15px] font-semibold text-white transition hover:bg-brand">
            <LayoutTemplate className="size-4" /> Start my store
          </Link>
        </div>
      </section>
      <SampleStoresStrip />
    </>
  );
}
