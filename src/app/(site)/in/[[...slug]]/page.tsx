import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin, Store, Warehouse } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { ButtonLink } from "@/components/ui/Button";
import { formatINR, slugify } from "@/lib/format";
import { buildMetadata } from "@/features/seo/metadata";
import { getGuide, listGuides, localBundle, localGate, placesWithItems, resolveCategory, stateIdeas, type Guide, type LocalItem } from "@/features/seo/local";
import { JsonLd, breadcrumbLd, faqLd, localServiceLd } from "@/features/seo/jsonld";
import { FaqList, PageHero } from "@/features/seo/components/Parts";
import { Md, mdPlain } from "@/features/seo/markdown";

type P = { params: Promise<{ slug?: string[] }> };

type Ctx = { level: "hub" | "state" | "city" | "category"; guide?: Guide; city?: string; category?: { slug: string; name: string }; path: string };

async function resolve(slug: string[] = []): Promise<Ctx | null> {
  if (slug.length === 0) return { level: "hub", path: "/in" };
  if (slug.length > 3) return null;
  const guide = await getGuide(slug[0]!);
  if (!guide) return null;
  if (slug.length === 1) return { level: "state", guide, path: `/in/${guide.slug}` };
  const places = await placesWithItems();
  const city = [...guide.cities, ...places.filter((p) => slugify(p.state) === guide.slug && p.city).map((p) => p.city!)].find((c) => slugify(c) === slug[1]);
  if (!city) return null;
  if (slug.length === 2) return { level: "city", guide, city, path: `/in/${guide.slug}/${slug[1]}` };
  const category = await resolveCategory(slug[2]!);
  if (!category) return null;
  return { level: "category", guide, city, category, path: `/in/${guide.slug}/${slug[1]}/${slug[2]}` };
}

async function load(ctx: Ctx) {
  if (ctx.level === "hub" || !ctx.guide) return null;
  const g = ctx.guide;
  const bundle = await localBundle(g.name, ctx.level === "state" ? "" : ctx.city, ctx.category?.slug ?? "");
  const parent = ctx.level === "state" ? null : await localBundle(g.name, ctx.level === "category" ? ctx.city : "");
  const gate = await localGate(ctx.level, bundle, parent, ctx.level === "state" && Boolean(g.guidance));
  return { bundle, gate };
}

function titles(ctx: Ctx) {
  const g = ctx.guide;
  if (ctx.level === "hub") return { title: "Start and grow a business in every Indian state", desc: "State-wise guides, GST codes, registration pointers and the businesses, products and events on Sky Brand near you." };
  if (ctx.level === "state") return { title: `Start a business in ${g!.name}: registrations, GST code ${g!.gst_code ?? ""} and local listings`.replace("  ", " "), desc: `Practical guidance for starting and selling from ${g!.name}: GST state code, registrations, single-window pointers, plus real businesses and events on Sky Brand.` };
  if (ctx.level === "city") return { title: `Businesses, products and events in ${ctx.city}, ${g!.name}`, desc: `What is on Sky Brand in ${ctx.city}: local storefronts, products, webinars, warehouses and experts, plus how to start a business here.` };
  return { title: `${ctx.category!.name} in ${ctx.city}, ${g!.name}`, desc: `${ctx.category!.name} businesses and products from ${ctx.city} on Sky Brand, with guidance to start one.` };
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const ctx = await resolve((await params).slug);
  if (!ctx) return { title: "Page not found", robots: { index: false } };
  const t = titles(ctx);
  const data = await load(ctx);
  return buildMetadata({ title: t.title, description: t.desc, path: ctx.path, noindex: data ? !data.gate.indexable : false, kicker: ctx.city ? `${ctx.city}, ${ctx.guide?.name}` : ctx.guide?.name ?? "India" });
}

function Items({ title, items, icon }: { title: string; items: LocalItem[]; icon?: React.ReactNode }) {
  if (!items.length) return null;
  return (
    <section className="mt-10">
      <h2 className="flex items-center gap-2 font-display text-2xl font-bold">{icon}{title}</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((i) => (
          <Link key={i.key} href={i.path} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3 transition hover:-translate-y-0.5 hover:shadow-lift">
            <Img src={i.image} alt="" className="size-14 shrink-0 rounded-xl" />
            <span className="min-w-0"><span className="block truncate text-[15px] font-semibold text-ink">{i.name}</span>{i.sub && <span className="block truncate text-[12px] text-muted">{i.sub}</span>}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export default async function LocalPage({ params }: P) {
  const ctx = await resolve((await params).slug);
  if (!ctx) notFound();

  if (ctx.level === "hub") {
    const guides = await listGuides();
    return (
      <>
        <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "India", path: "/in" }])} />
        <PageHero eyebrow="Local guides" title="Your state." accent="Your business." intro="GST state codes, registration pointers and what is happening on Sky Brand near you — for every state and union territory." crumbs={[{ name: "Home", href: "/" }, { name: "India" }]} />
        <div className="wrap grid gap-3 py-10 sm:grid-cols-2 lg:grid-cols-4">
          {guides.map((g) => <Link key={g.slug} href={`/in/${g.slug}`} className="rounded-2xl border border-line bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-lift"><p className="font-display text-lg font-bold">{g.name}</p><p className="text-[12px] text-muted">{g.kind === "ut" ? "Union territory" : "State"} · GST code {g.gst_code}</p></Link>)}
        </div>
      </>
    );
  }

  const g = ctx.guide!;
  const data = (await load(ctx))!;
  const { bundle: b, gate } = data;
  const placeName = ctx.level === "state" ? g.name : `${ctx.city}, ${g.name}`;
  const t = titles(ctx);
  const [places, ideas, allGuides] = await Promise.all([placesWithItems(), ctx.level === "state" ? stateIdeas(g.strengths) : Promise.resolve([]), ctx.level === "state" ? listGuides() : Promise.resolve([])]);
  const nearby = ctx.level === "state" ? allGuides.filter((x) => x.region && x.region === g.region && x.slug !== g.slug).slice(0, 8) : [];
  const cityLinks = ctx.level === "state" ? [...new Map(places.filter((p) => p.city && slugify(p.state) === g.slug).map((p) => [slugify(p.city!), p.city!])).entries()] : [];
  const faqs = [
    ...(ctx.level === "state" && g.gst_code ? [{ q: `What is the GST state code for ${g.name}?`, a: `${g.name} uses GST state code ${g.gst_code}. It forms the first two digits of every GSTIN registered in the state.` }] : []),
    { q: `How do I start a business in ${placeName}?`, a: `Decide your structure, register for GST and Udyam if they apply to you, get any local licences (trade, shop & establishment, food safety), open a current account and set up your storefront. The Sky Brand Business Engine walks you through it: /start.` },
    { q: `Can I sell on Sky Brand from ${placeName}?`, a: `Yes. Sellers anywhere in India can open a storefront, list products and receive orders; buyers are matched by pincode and delivery rules at checkout.` },
    ...(ctx.level === "state" ? g.faq : []),
  ];
  const ldItems = [...b.stores.map((s) => ({ name: s.name, path: `/store/${s.slug}` })), ...b.webinars.map((w) => ({ name: w.name, path: w.path }))];
  const ld = [
    breadcrumbLd([{ name: "Home", path: "/" }, { name: "India", path: "/in" }, { name: g.name, path: `/in/${g.slug}` }, ...(ctx.city ? [{ name: ctx.city, path: `/in/${g.slug}/${slugify(ctx.city)}` }] : []), ...(ctx.category ? [{ name: ctx.category.name, path: ctx.path }] : [])]),
    ...localServiceLd({ name: `Sky Brand in ${placeName}`, description: t.desc, path: ctx.path, area: ctx.city ?? g.name, areaType: ctx.city ? "City" : "State", items: ldItems }),
    faqLd(faqs.map((f) => ({ q: f.q, a: f.a }))),
  ].filter(Boolean) as Record<string, unknown>[];
  return (
    <>
      <JsonLd data={ld} />
      <PageHero eyebrow={ctx.level === "state" ? (g.kind === "ut" ? "Union territory guide" : "State guide") : "Local page"} title={ctx.category ? `${ctx.category.name} in` : ctx.level === "city" ? "Sky Brand in" : "Start and sell from"} accent={`${placeName}.`} intro={ctx.level === "state" && g.strengths ? `${g.name} is known for ${g.strengths}.` : t.desc} crumbs={[{ name: "Home", href: "/" }, { name: "India", href: "/in" }, ...(ctx.level === "state" ? [{ name: g.name }] : [{ name: g.name, href: `/in/${g.slug}` }, { name: ctx.city! }])]} />
      <div className="wrap py-8">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[["Businesses", b.stores.length, Store], ["Products", b.products.length, Store], ["Events", b.webinars.length, MapPin], ["Warehouses", b.warehouses.length, Warehouse]].map(([l, n, Icon]) => {
            const I = Icon as typeof Store;
            return <div key={l as string} className="rounded-2xl border border-line bg-white p-4"><I className="size-5 text-brand" /><p className="mt-2 font-display text-3xl font-bold">{n as number}</p><p className="text-[12px] text-muted">{l as string} on Sky Brand{ctx.level === "state" ? "" : ` in ${ctx.city}`}</p></div>;
          })}
        </div>
        {!gate.indexable && <p className="mt-4 rounded-xl bg-mist p-3 text-[13px] text-muted">Not many listings here yet. Be among the first businesses in {placeName} — <Link href="/start" className="font-semibold text-brand">start your storefront</Link>.</p>}
        {ctx.level === "state" && (
          <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">
            <div className="max-w-3xl">
              <h2 className="font-display text-2xl font-bold">Starting a business in {g.name}</h2>
              <Md source={g.guidance} />
            </div>
            <aside className="h-fit rounded-2xl border border-line bg-white p-5 text-[14px]">
              <p className="eyebrow text-brand">Quick facts</p>
              <dl className="mt-3 space-y-2">
                {g.gst_code && <div><dt className="text-muted">GST state code</dt><dd className="font-semibold">{g.gst_code}</dd></div>}
                {g.capital && <div><dt className="text-muted">Capital</dt><dd className="font-semibold">{g.capital}</dd></div>}
                {g.single_window && <div><dt className="text-muted">Investor / single-window portal</dt><dd className="font-semibold">{g.single_window}</dd></div>}
                {g.cities.length > 0 && <div><dt className="text-muted">Major cities</dt><dd className="font-semibold">{g.cities.join(", ")}</dd></div>}
              </dl>
              <p className="mt-3 text-[11px] text-faint">Always confirm current rules with the official state portal or a professional.</p>
            </aside>
          </div>
        )}
        {ctx.level === "state" && ideas.length > 0 && (
          <section className="mt-10">
            <h2 className="font-display text-2xl font-bold">Business ideas that fit {g.name}</h2>
            {g.strengths && <p className="mt-1 max-w-3xl text-[14px] text-muted">{g.name} is known for {g.strengths}. These business types from our directory match that — each page lists investment, licences and launch steps.</p>}
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {ideas.map((i) => (
                <Link key={i.slug} href={`/business/${i.slug}`} className="rounded-2xl border border-line bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-lift">
                  <p className="font-display text-lg font-bold">{i.name}</p>
                  {i.tagline && <p className="mt-0.5 line-clamp-2 text-[13px] text-muted">{i.tagline}</p>}
                  {i.investment_min != null && i.investment_max != null && <p className="mt-2 text-[12.5px] font-semibold text-brand">Investment {formatINR(Number(i.investment_min))} – {formatINR(Number(i.investment_max))}{i.time_to_launch ? ` · launch in ${i.time_to_launch}` : ""}</p>}
                </Link>
              ))}
            </div>
          </section>
        )}
        <Items title={`Businesses in ${placeName}`} items={b.all.filter((i) => i.kind === "store")} icon={<Store className="size-6 text-brand" />} />
        <Items title="Products from local businesses" items={b.products} />
        <Items title="Events and webinars" items={b.webinars} />
        <Items title="Warehouses and stores" items={b.warehouses} />
        <Items title="Experts nearby" items={b.experts} />
        {cityLinks.length > 0 && (
          <section className="mt-10"><h2 className="font-display text-2xl font-bold">Cities in {g.name} on Sky Brand</h2><div className="mt-3 flex flex-wrap gap-2">{cityLinks.map(([s, n]) => <Link key={s} href={`/in/${g.slug}/${s}`} className="rounded-full border border-line px-3.5 py-1.5 text-sm hover:border-brand hover:text-brand">{n}</Link>)}</div></section>
        )}
        {nearby.length > 0 && (
          <section className="mt-10"><h2 className="font-display text-2xl font-bold">Nearby states and union territories</h2><div className="mt-3 flex flex-wrap gap-2">{nearby.map((n) => <Link key={n.slug} href={`/in/${n.slug}`} className="rounded-full border border-line bg-white px-3 py-1.5 text-sm font-medium hover:border-brand">{n.name}</Link>)}</div></section>
        )}
        <FaqList heading={`Questions about ${placeName}`} items={faqs.map((f) => ({ q: f.q, a: <Md source={f.a} /> }))} />
        <section className="mt-10 grid gap-3 sm:grid-cols-3">
          {[["/business", "300+ business ideas to start"], ["/learn", "Courses on starting and running a business"], ["/blog", "Guides: GST, Udyam, selling online"]].map(([h, l]) => <Link key={h} href={h!} className="rounded-2xl bg-mist p-4 text-sm font-semibold hover:text-brand">{l} →</Link>)}
        </section>
        <div className="mt-8"><ButtonLink href="/start" arrow>Start your business in {placeName}</ButtonLink></div>
        {ctx.level !== "state" && <p className="mt-4 text-sm"><Link href={`/in/${g.slug}`} className="font-semibold text-brand">← All of {g.name}</Link></p>}
        <p className="sr-only">{mdPlain(g.guidance).slice(0, 0)}</p>
      </div>
    </>
  );
}

// Public page: built once and shared by every visitor (ISR), refreshed in the background every 3600s and right away when staff edit it
// (revalidatePath in the admin actions / src/lib/publicCache.ts). Must stay free of cookies()/headers(): personal bits belong in client islands.
export const revalidate = 3600;
export function generateStaticParams() {
  return []; // nothing at build time (no database needed); each page is generated on its first visit, then cached
}
