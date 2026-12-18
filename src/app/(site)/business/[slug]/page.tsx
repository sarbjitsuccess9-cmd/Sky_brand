import type { Metadata } from "next";
import { buildMetadata } from "@/features/seo/metadata";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, BadgeCheck, CheckCircle2, ChevronRight, Clock3, Coins, FileCheck2, Globe2, LayoutTemplate, MessagesSquare, Percent, Receipt, Rocket, ShoppingBag, Wallet, Wrench } from "lucide-react";
import { categoryForType, getBusinessType, getBusinessTypeExtra, listTypesInSector } from "@/features/business/queries";
import { SampleStoresStrip } from "@/features/business/components/SampleStores";
import { TestimonialsSection } from "@/features/business/components/Testimonials";
import { JsonLd, faqLd } from "@/features/seo/jsonld";
import { formatInvestment, MODE_LABEL } from "@/features/business/format";
import { TypeCard } from "@/features/business/components/TypeCard";
import { listLiveStores, listTemplates } from "@/features/storefront/queries";
import { Img } from "@/components/ui/Bits";
import { Carousel } from "@/components/ui/Interactive";
import { Reveal } from "@/components/motion/Reveal";
import { idSlug } from "@/lib/format";

type Props = { params: Promise<{ slug: string }> };

/** Sample brands store a coarse industry_sector; show those matching this type's sector, else (empty string) any sample. */
const SECTOR_MAP: Record<string, string> = { "food-restaurants": "food", "food-processing": "food", agriculture: "agri", "home-living": "retail", "retail-ecommerce": "retail", fashion: "fashion", "jewellery-luxury": "fashion", "software-apps": "services", marketing: "services", "creative-design": "services", "professional-services": "services", "green-energy": "energy", "ev-mobility": "energy", "fitness-sports": "fitness", education: "education", manufacturing: "b2b", "b2b-wholesale": "b2b", "beauty-wellness": "beauty" };
const sectorFilter = (sector: string) => SECTOR_MAP[sector] ?? "";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = (await params).slug;
  const [t, x] = await Promise.all([getBusinessType(slug), getBusinessTypeExtra(slug)]);
  if (!t) return { title: "Business type", robots: { index: false } };
  const title = (x?.seo_title || `Start a ${t.name.toLowerCase()} business in India`).replace(/\s*[|·-]\s*Sky[- ]?[Bb]rand\s*$/, "");
  const description = x?.seo_description || t.description || t.tagline || title;
  return buildMetadata({ title, description, path: `/business/${t.slug}`, image: x?.hero_image || t.image || undefined, kicker: "Business idea" });
}

// /business/[slug] — one business type: what it is, money, time, licences, launch steps, revenue, storefront.
export default async function BusinessTypePage({ params }: Props) {
  const slug = (await params).slug;
  const [t, extra] = await Promise.all([getBusinessType(slug), getBusinessTypeExtra(slug)]);
  if (!t) notFound();
  const templateSlug = t.template_slug ?? t.sector_template ?? "aurora";
  const [siblings, templates, category, stores] = await Promise.all([
    listTypesInSector(t.sector),
    listTemplates(),
    categoryForType(t),
    listLiveStores({ template: templateSlug, limit: 3, audience: "anon" }),
  ]);
  const template = templates.find((x) => x.slug === templateSlug) ?? templates[0];
  const related = siblings.filter((x) => x.slug !== t.slug);
  const startHref = `/start?type=${encodeURIComponent(t.slug)}`;

  const facts = [
    { icon: Wallet, label: "Investment", value: formatInvestment(t.investment_min, t.investment_max) },
    { icon: Clock3, label: "Time to launch", value: t.time_to_launch ?? "Flexible" },
    { icon: Globe2, label: "Works", value: MODE_LABEL[t.mode] },
    { icon: FileCheck2, label: "Licences", value: `${t.licences.length} to file` },
  ];

  return (
    <>
      {/* Hero */}
      <section className="wrap pt-4 sm:pt-6">
        <div className="relative isolate overflow-hidden rounded-3xl bg-night text-white">
          <Img src={t.image} alt="" className="absolute inset-0 -z-20 size-full animate-pan opacity-70" loading="eager" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-night via-night/85 to-night/20" />
          <div className="grid gap-8 p-6 sm:p-10 lg:grid-cols-[1.3fr_1fr] lg:items-end">
            <div>
              <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-[12px] text-white/55">
                <Link href="/business" className="hover:text-white">Businesses</Link>
                <ChevronRight className="size-3" />
                <Link href={`/business/sector/${t.sector}`} className="hover:text-white">{t.sector_name}</Link>
                <ChevronRight className="size-3" />
                <span className="text-white">{t.name}</span>
              </nav>
              <h1 className="mt-4 font-display text-4xl font-extrabold leading-[0.95] tracking-[-0.035em] sm:text-6xl">{t.name}</h1>
              <p className="mt-3 max-w-xl font-serif text-xl italic text-white/80 sm:text-2xl">{t.tagline}</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href={startHref} className="group inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-[15px] font-semibold shadow-glow transition hover:brightness-110">
                  <Rocket className="size-4" /> Start this business <ArrowRight className="size-4 transition group-hover:translate-x-1" />
                </Link>
                <Link href="/experts" className="inline-flex h-12 items-center gap-2 rounded-full border border-white/25 px-6 text-[15px] font-semibold transition hover:border-white">
                  <MessagesSquare className="size-4" /> Ask an expert first
                </Link>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {facts.map(({ icon: Icon, label, value }) => (
                <div key={label} className="glass rounded-2xl p-4">
                  <Icon className="size-4 text-glow" />
                  <p className="mt-2 text-[11px] uppercase tracking-[0.16em] text-white/55">{label}</p>
                  <p className="font-display text-lg font-bold leading-tight">{value}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* What it is + revenue */}
      <section className="wrap grid gap-6 py-10 lg:grid-cols-[1.2fr_1fr]">
        <Reveal>
          <p className="eyebrow text-brand">What it is</p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
            An {MODE_LABEL[t.mode].toLowerCase()} business in <span className="font-serif font-normal italic text-gradient-brand">{t.sector_name.toLowerCase()}.</span>
          </h2>
          <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-muted">{t.description}</p>
          <div className="mt-6 flex flex-wrap gap-2">
            {category && (
              <Link href={`/shop/category/${idSlug(category.id, category.name)}`} className="inline-flex items-center gap-2 rounded-full bg-mist px-4 py-2 text-[13px] font-semibold transition hover:bg-brand-50">
                <ShoppingBag className="size-4 text-brand" /> See what sells in {category.name}
              </Link>
            )}
            <Link href={`/business/sector/${t.sector}`} className="inline-flex items-center gap-2 rounded-full bg-mist px-4 py-2 text-[13px] font-semibold transition hover:bg-brand-50">
              More in {t.sector_name} <ArrowRight className="size-4" />
            </Link>
          </div>
        </Reveal>
        <Reveal delay={0.1}>
          <div className="rounded-3xl bg-gradient-to-br from-brand via-brand-700 to-night p-6 text-white sm:p-8">
            <p className="eyebrow text-white/70">How it makes money</p>
            <ul className="mt-4 space-y-3">
              {t.revenue_models.map((r, i) => (
                <li key={r} className="flex items-center gap-3 rounded-2xl bg-white/10 p-3.5 backdrop-blur">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white font-display font-extrabold text-brand">{i + 1}</span>
                  <span className="flex-1 font-semibold">{r}</span>
                  <Coins className="size-4 text-glow" />
                </li>
              ))}
            </ul>
          </div>
        </Reveal>
      </section>

      {/* Practical guidance (sky_business_type_extra) */}
      {extra && (
        <section className="wrap pb-6">
          <JsonLd data={faqLd(extra.faqs)} />
          <div className="grid gap-4 lg:grid-cols-3">
            <Reveal className="rounded-3xl border border-line bg-white p-6 shadow-card">
              <p className="eyebrow text-brand">Who it suits</p>
              <p className="mt-2 text-[15px] leading-relaxed">{extra.who_its_for}</p>
              {extra.startup_band && <p className="mt-4 rounded-2xl bg-mist px-4 py-3 text-[13.5px]"><b>Typical start-up cost:</b> {extra.startup_band}</p>}
              {extra.plan_fit && (
                <p className="mt-3 text-[13.5px] text-muted"><b className="text-ink">Plan fit: {extra.plan_fit[0]!.toUpperCase() + extra.plan_fit.slice(1)}.</b> {extra.plan_note} <Link href="/you#plans" className="font-semibold text-brand hover:underline">Compare plans</Link></p>
              )}
            </Reveal>
            <Reveal delay={0.05} className="rounded-3xl border border-line bg-white p-6 shadow-card">
              <p className="eyebrow text-brand"><Wrench className="mr-1 inline size-3.5" /> Skills that help</p>
              <ul className="mt-3 space-y-2 text-[14.5px]">{extra.skills.map((k) => <li key={k} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok" /> {k}</li>)}</ul>
              {(extra.typical_products.length > 0 || extra.typical_services.length > 0) && (
                <div className="mt-5 border-t border-line pt-4 text-[14px]">
                  {extra.typical_products.length > 0 && <p><b>What you sell:</b> {extra.typical_products.join(" · ")}</p>}
                  {extra.typical_services.length > 0 && <p className="mt-2"><b>Services you offer:</b> {extra.typical_services.join(" · ")}</p>}
                </div>
              )}
            </Reveal>
            <Reveal delay={0.1} className="rounded-3xl border border-line bg-white p-6 shadow-card">
              <p className="eyebrow text-brand"><Percent className="mr-1 inline size-3.5" /> Margins</p>
              <p className="mt-2 text-[14.5px] leading-relaxed">{extra.margin_note}</p>
              <p className="eyebrow mt-5 text-brand"><Receipt className="mr-1 inline size-3.5" /> GST and licences</p>
              <p className="mt-2 text-[14.5px] leading-relaxed">{extra.gst_note}</p>
              <p className="mt-3 text-[12px] text-faint">General guidance, not tax or legal advice. Rules and rates change: confirm with a CA or the official portals.</p>
            </Reveal>
          </div>
        </section>
      )}

      {/* Licences + launch steps */}
      <section className="bg-mist py-12">
        <div className="wrap grid gap-8 lg:grid-cols-[1fr_1.3fr]">
          <div>
            <p className="eyebrow text-brand">Papers you need</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">Licences & registrations</h2>
            <p className="mt-2 text-[14px] text-muted">Your Sky advisor files these with you — every plan includes documents (Spark 1, Ignite 2–3, Empire 6+).</p>
            <ul className="mt-5 space-y-2.5">
              {t.licences.map((l) => (
                <li key={l} className="flex items-start gap-3 rounded-2xl border border-line bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-card">
                  <BadgeCheck className="mt-0.5 size-5 shrink-0 text-ok" />
                  <span className="text-[15px] font-medium">{l}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="eyebrow text-brand">Launch plan</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">From idea to first order</h2>
            <ol className="relative mt-6 space-y-4 before:absolute before:bottom-4 before:left-[19px] before:top-4 before:w-0.5 before:bg-gradient-to-b before:from-brand before:to-glow">
              {t.steps.map((s, i) => (
                <Reveal key={s.title} as="li" delay={i * 0.05} className="relative flex gap-4">
                  <span className="relative z-10 grid size-10 shrink-0 place-items-center rounded-full bg-ink font-display font-bold text-white ring-4 ring-mist">{i + 1}</span>
                  <div className="flex-1 rounded-2xl bg-white p-4 shadow-card">
                    <p className="font-semibold">{s.title}</p>
                    <p className="mt-0.5 text-[14px] text-muted">{s.body}</p>
                  </div>
                </Reveal>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* Storefront */}
      {template && (
        <section className="wrap py-12">
          <div className="grid overflow-hidden rounded-3xl border border-line bg-white lg:grid-cols-[1.1fr_1fr]">
            <div className="relative min-h-72 overflow-hidden bg-night">
              <Img src={template.preview_image ?? t.image} alt="" className="absolute inset-0 size-full animate-pan opacity-90" />
              <div className="absolute inset-x-5 bottom-5 rounded-2xl bg-white/90 p-4 shadow-lift backdrop-blur">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand">Storefront design</p>
                <p className="font-display text-2xl font-bold">{template.name}</p>
                <p className="text-[13px] text-muted">{template.description}</p>
              </div>
            </div>
            <div className="flex flex-col justify-center p-6 sm:p-10">
              <LayoutTemplate className="size-6 text-brand" />
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight">Your store, ready on launch day.</h2>
              <p className="mt-2 text-[15px] text-muted">
                {t.name} businesses get the <strong>{template.name}</strong> design by default — you can switch to any of {templates.length} designs, reorder sections and change colours later.
              </p>
              <ul className="mt-5 grid gap-2 sm:grid-cols-2">
                {["Payments & COD", "WhatsApp orders", "GST invoices", "Google-ready pages"].map((x) => (
                  <li key={x} className="flex items-center gap-2 text-[14px]">
                    <CheckCircle2 className="size-4 text-ok" /> {x}
                  </li>
                ))}
              </ul>
              {stores.length > 0 && (
                <div className="mt-6">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-faint">Live stores on this design</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {stores.map((s) => (
                      <Link key={s.slug} href={`/store/${s.slug}`} className="inline-flex items-center gap-2 rounded-full border border-line py-1 pl-1 pr-3 text-[13px] font-semibold transition hover:border-ink">
                        <Img src={s.logo ?? s.heroImage} alt="" className="size-7 rounded-full" /> {s.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href={startHref} className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[14px] font-semibold text-white transition hover:bg-brand">
                  Build my {t.name.toLowerCase()} store <ArrowRight className="size-4" />
                </Link>
                <Link href="/stores" className="inline-flex h-11 items-center rounded-full border border-line px-5 text-[14px] font-semibold transition hover:border-ink">
                  See every design
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {extra && extra.faqs.length > 0 && (
        <section className="wrap pb-6">
          <h2 className="font-display text-2xl font-bold tracking-tight">Questions about starting a {t.name.toLowerCase()}</h2>
          <div className="mt-4 divide-y divide-line overflow-hidden rounded-3xl border border-line bg-white">
            {extra.faqs.map((f) => (
              <details key={f.q} className="group p-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15.5px] font-semibold">{f.q}<span className="text-brand transition group-open:rotate-45">+</span></summary>
                <p className="mt-3 text-[14.5px] leading-relaxed text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      )}

      <TestimonialsSection on="business" slug={t.slug} title={`Founders in ${t.sector_name.toLowerCase()}`} />
      <SampleStoresStrip sector={sectorFilter(t.sector)} title="Sample storefronts to browse" limit={3} />

      {/* Related */}
      {related.length > 0 && (
        <section className="wrap pb-24 lg:pb-16">
          <div className="mb-4 flex items-end justify-between">
            <h2 className="font-display text-2xl font-bold tracking-tight">More in {t.sector_name}</h2>
            <Link href={`/business/sector/${t.sector}`} className="text-[13px] font-semibold text-brand hover:underline">
              See all {siblings.length}
            </Link>
          </div>
          <Carousel slideClass="basis-[70%] sm:basis-1/3 lg:basis-1/5" gap="gap-3 sm:gap-4">
            {related.map((r) => (
              <TypeCard key={r.slug} t={r} className="h-full" />
            ))}
          </Carousel>
        </section>
      )}

      {/* Phone action bar */}
      <div className="fixed inset-x-0 bottom-[calc(60px+env(safe-area-inset-bottom))] z-40 border-t border-line bg-white/95 px-4 py-2.5 backdrop-blur-xl lg:hidden">
        <Link href={startHref} className="flex h-12 items-center justify-center gap-2 rounded-full bg-brand text-[15px] font-semibold text-white shadow-glow">
          <Rocket className="size-4" /> Start this business
        </Link>
      </div>
    </>
  );
}

// Public page: built once and shared by every visitor (ISR), refreshed in the background every 600s and right away when staff edit it
// (revalidatePath in the admin actions / src/lib/publicCache.ts). Must stay free of cookies()/headers(): personal bits belong in client islands.
export const revalidate = 600;
export function generateStaticParams() {
  return []; // nothing at build time (no database needed); each page is generated on its first visit, then cached
}
