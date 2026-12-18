import type { Metadata } from "next";
import { buildMetadata } from "@/features/seo/metadata";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ChevronRight, Globe2, LayoutTemplate, Store, Wallet } from "lucide-react";
import { getSector, listSectors, listTypesInSector } from "@/features/business/queries";
import { formatInvestment } from "@/features/business/format";
import { TypeCard } from "@/features/business/components/TypeCard";
import { listTemplates } from "@/features/storefront/queries";
import { listCategories } from "@/features/catalog/queries";
import { Img } from "@/components/ui/Bits";
import { idSlug } from "@/lib/format";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await getSector((await params).slug);
  return s ? buildMetadata({ title: `${s.name}: business ideas, costs and licences`, description: s.description ?? s.tagline ?? `${s.name} business ideas in India with startup cost, licences and launch steps.`, path: `/business/sector/${s.slug}`, image: s.image || undefined, kicker: "Sector" }) : { title: "Sector", robots: { index: false } };
}

// /business/sector/[slug] — every business type in one sector, its storefront design and marketplace categories.
export default async function SectorPage({ params }: Props) {
  const { slug } = await params;
  const sector = await getSector(slug);
  if (!sector) notFound();
  const [types, sectors, templates, categories] = await Promise.all([listTypesInSector(slug), listSectors(), listTemplates(), listCategories()]);
  const template = templates.find((t) => t.slug === sector.template_slug);
  const kws = String(sector.match_keywords ?? "").split(",").map((k) => k.trim().toLowerCase()).filter(Boolean);
  const cats = categories.filter((c) => kws.some((k) => c.name.toLowerCase().includes(k)));
  const mins = types.map((t) => t.investment_min ?? 0).filter(Boolean);
  const maxs = types.map((t) => t.investment_max ?? 0).filter(Boolean);
  const online = types.filter((t) => t.mode !== "offline").length;
  const others = sectors.filter((s) => s.slug !== slug);

  return (
    <>
      <section className="wrap pt-4 sm:pt-6">
        <div className="relative isolate overflow-hidden rounded-3xl bg-night text-white">
          <Img src={sector.image} alt="" className="absolute inset-0 -z-20 size-full animate-pan opacity-70" loading="eager" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-night via-night/80 to-transparent" />
          <div className="p-6 sm:p-10">
            <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-[12px] text-white/55">
              <Link href="/business" className="hover:text-white">Businesses</Link>
              <ChevronRight className="size-3" />
              <span className="text-white">{sector.name}</span>
            </nav>
            <h1 className="mt-4 max-w-3xl font-display text-4xl font-extrabold leading-[0.95] tracking-[-0.035em] sm:text-6xl">{sector.name}</h1>
            <p className="mt-3 max-w-xl font-serif text-xl italic text-white/80">{sector.tagline}</p>
            <div className="mt-6 flex flex-wrap gap-2 text-[13px]">
              <span className="glass inline-flex items-center gap-1.5 rounded-full px-3.5 py-2"><Store className="size-4" /> {types.length} business types</span>
              <span className="glass inline-flex items-center gap-1.5 rounded-full px-3.5 py-2">
                <Wallet className="size-4" /> {formatInvestment(mins.length ? Math.min(...mins) : null, maxs.length ? Math.max(...maxs) : null)}
              </span>
              <span className="glass inline-flex items-center gap-1.5 rounded-full px-3.5 py-2"><Globe2 className="size-4" /> {online} can sell online</span>
            </div>
          </div>
        </div>
      </section>

      <section className="wrap py-8">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
          {types.map((t) => (
            <TypeCard key={t.slug} t={t} className="h-full" />
          ))}
        </div>
      </section>

      <section className="wrap grid gap-4 pb-10 lg:grid-cols-[1.2fr_1fr]">
        {template && (
          <div className="relative isolate flex min-h-64 items-end overflow-hidden rounded-3xl p-6 text-white sm:p-8">
            <Img src={template.preview_image ?? sector.image} alt="" className="absolute inset-0 -z-20 size-full" />
            <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />
            <div>
              <LayoutTemplate className="size-5 text-glow" />
              <p className="mt-2 text-[12px] font-semibold uppercase tracking-[0.18em] text-white/70">Storefront built for {sector.name.toLowerCase()}</p>
              <p className="font-display text-3xl font-bold">{template.name}</p>
              <p className="max-w-md text-[14px] text-white/75">{template.description}</p>
              <Link href="/stores" className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-white px-4 text-[13px] font-semibold text-ink">
                See all designs <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        )}
        <div className="rounded-3xl border border-line bg-white p-6 sm:p-8">
          <p className="eyebrow text-brand">Marketplace</p>
          <h2 className="mt-2 font-display text-2xl font-bold tracking-tight">Where these businesses sell</h2>
          {cats.length ? (
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {cats.slice(0, 6).map((c) => (
                <Link key={c.id} href={`/shop/category/${idSlug(c.id, c.name)}`} className="group flex items-center gap-3 rounded-2xl border border-line p-2.5 transition hover:border-ink">
                  <Img src={c.image ?? ""} alt="" className="size-12 rounded-xl" />
                  <span className="text-[14px] font-semibold leading-tight">{c.name}</span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-[14px] text-muted">Services in this sector sell through storefronts, bookings and B2B leads rather than marketplace shelves.</p>
          )}
          <Link href="/start" className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-brand px-5 text-[14px] font-semibold text-white shadow-glow">
            Start in {sector.name.split(",")[0]} <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>

      <section className="border-t border-line bg-mist py-10">
        <div className="wrap">
          <h2 className="font-display text-2xl font-bold tracking-tight">Other sectors</h2>
          <div className="no-scrollbar -mx-4 mt-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1">
            {others.map((s) => (
              <Link key={s.slug} href={`/business/sector/${s.slug}`} className="group relative h-28 w-44 shrink-0 snap-start overflow-hidden rounded-2xl text-white">
                <Img src={s.image} alt="" className="absolute inset-0 size-full transition duration-700 group-hover:scale-110" />
                <span className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
                <span className="absolute inset-x-3 bottom-3 font-display text-[14px] font-bold leading-tight">
                  {s.name}
                  <span className="block font-mono text-[11px] font-normal text-white/70">{s.type_count} types</span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

// Public page: built once and shared by every visitor (ISR), refreshed in the background every 600s and right away when staff edit it
// (revalidatePath in the admin actions / src/lib/publicCache.ts). Must stay free of cookies()/headers(): personal bits belong in client islands.
export const revalidate = 600;
export function generateStaticParams() {
  return []; // nothing at build time (no database needed); each page is generated on its first visit, then cached
}
