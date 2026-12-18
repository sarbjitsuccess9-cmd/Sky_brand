import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, BadgeCheck } from "lucide-react";
import { buildMetadata } from "@/features/seo/metadata";
import { JsonLd, breadcrumbLd, faqLd } from "@/features/seo/jsonld";
import { Crumbs, FaqList, PageHero } from "@/features/seo/components/Parts";
import { Md } from "@/features/seo/markdown";
import { absUrl } from "@/features/seo/site";
import { listServiceCatalog } from "@/features/business/queries";
import { getPostBySlug } from "@/features/seo/queries";
import { Img } from "@/components/ui/Bits";

type P = { params: Promise<{ slug: string }> };
const safeHref = (h: string | null) => (h && h.startsWith("/") && !h.startsWith("//") ? h : "/enquire");

// Which articles and guides sit next to each service (real pages; checked at render, missing ones are skipped).
const RELATED_POSTS: Record<string, string[]> = {
  "launch-your-business": ["how-to-start-a-business-in-india", "how-to-choose-a-business-idea-that-fits-your-skills-and-budget"],
  "business-registration-and-licences": ["udyam-gst-fssai-iec-registrations-compared", "how-to-get-udyam-registration"],
  "gst-and-books": ["what-must-be-on-a-gst-invoice", "bookkeeping-and-invoicing-habits-for-small-business-owners"],
  "storefront-design": ["seo-basics-for-small-business-websites-in-india", "how-sky-brand-storefront-helps-you-get-found"],
  "brand-kit-and-pdf-catalogues": ["how-to-respond-to-b2b-enquiries-and-send-a-quotation"],
  "sell-to-businesses": ["how-to-start-a-wholesale-or-b2b-business", "how-to-compare-b2b-marketplaces-and-directories-before-you-pay"],
  "warehousing-and-fulfilment": ["shipping-and-packaging-basics-for-small-sellers-in-india", "warehousing-and-fulfilment-for-small-sellers"],
  "funding-and-loans": ["how-to-get-funding-for-a-small-business", "mudra-loan-explained-shishu-kishor-tarun"],
  "advertise-on-sky-brand": ["first-10000-rupees-marketing-where-to-spend-it"],
  "creator-partnerships": ["how-to-build-a-brand-on-social-media-for-a-small-business"],
};

export async function generateMetadata({ params }: P) {
  const slug = (await params).slug;
  const s = (await listServiceCatalog()).find((x) => x.slug === slug);
  if (!s) return { title: "Not found", robots: { index: false } };
  return buildMetadata({
    title: `${s.name}: what you get and how it works`,
    description: `${s.summary} ${s.who_for ? `For: ${s.who_for.toLowerCase()}. ` : ""}${s.timeline ? `Timeline: ${s.timeline.toLowerCase()}.` : ""}`,
    path: `/services/${s.slug}`, image: s.image || undefined, kicker: s.category,
  });
}

export default async function ServicePage({ params }: P) {
  const slug = (await params).slug;
  const all = await listServiceCatalog();
  const s = all.find((x) => x.slug === slug);
  if (!s) notFound();
  const related = all.filter((x) => x.category === s.category && x.slug !== s.slug).concat(all.filter((x) => x.category !== s.category && x.slug !== s.slug)).slice(0, 4);
  const wanted = RELATED_POSTS[s.slug] ?? [];
  const posts = (await Promise.all(wanted.map((w) => getPostBySlug(w)))).filter((p): p is NonNullable<typeof p> => Boolean(p));
  const faqs = [
    { q: `What is included in ${s.name.toLowerCase()}?`, a: s.deliverables.length ? `${s.deliverables.join("; ")}.` : s.summary },
    s.who_for ? { q: `Who is ${s.name.toLowerCase()} for?`, a: `${s.who_for}. ${s.summary}` } : null,
    s.timeline ? { q: `How long does ${s.name.toLowerCase()} take?`, a: `${s.timeline}. Our team confirms the scope and timeline with you before any work starts.` } : null,
    { q: "How much does it cost?", a: "Price depends on what you need. Our team confirms the scope and price with you before any paid work begins, and some parts are included in Business Engine plans — see the pricing page for what each plan includes." },
  ].filter((x): x is { q: string; a: string } => Boolean(x));
  const url = absUrl(`/services/${s.slug}`);
  return (
    <>
      <JsonLd data={[
        breadcrumbLd([{ name: "Home", path: "/" }, { name: "Services", path: "/services" }, { name: s.name, path: `/services/${s.slug}` }]),
        { "@context": "https://schema.org", "@type": "Service", name: s.name, serviceType: s.category, description: s.summary, url, areaServed: { "@type": "Country", name: "India" }, provider: { "@type": "Organization", name: "Sky Brand", url: absUrl("/") }, audience: s.who_for ? { "@type": "Audience", audienceType: s.who_for } : undefined },
        faqLd(faqs),
      ].filter(Boolean) as Record<string, unknown>[]} />
      <PageHero eyebrow={`Services · ${s.category}`} title={s.name} intro={s.summary} crumbs={[{ name: "Home", href: "/" }, { name: "Services", href: "/services" }, { name: s.name }]} />
      <div className="wrap grid grid-cols-1 gap-10 py-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="max-w-3xl">
          <div className="aspect-[16/7] overflow-hidden rounded-2xl bg-mist"><Img src={s.image} alt={`${s.name} on Sky Brand`} className="size-full" /></div>
          {s.description && <div className="mt-6"><h2 className="font-display text-2xl font-bold">How it works</h2><Md source={s.description} /></div>}
          {s.deliverables.length > 0 && (
            <>
              <h2 className="mt-8 font-display text-2xl font-bold">What you get</h2>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">{s.deliverables.map((d) => <li key={d} className="flex gap-2 rounded-xl border border-line bg-white p-3 text-[14.5px]"><BadgeCheck className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />{d}</li>)}</ul>
            </>
          )}
          <h2 className="mt-8 font-display text-2xl font-bold">How to start</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-6 text-[16px] leading-relaxed text-ink/85 marker:font-semibold marker:text-brand">
            <li>Tell us what you need, using the button on this page.</li>
            <li>Our team confirms the scope, timeline and price with you before anything is charged.</li>
            <li>You follow the progress in your account and can ask questions at any step.</li>
          </ol>
          <FaqList heading="Common questions" items={faqs.map((f) => ({ q: f.q, a: <p>{f.a}</p> }))} />
          {posts.length > 0 && (
            <>
              <h2 className="mt-10 font-display text-2xl font-bold">Read before you start</h2>
              <ul className="mt-3 space-y-2">{posts.map((p) => <li key={p.slug}><Link href={`/blog/${p.slug}`} className="font-semibold text-brand hover:underline">{p.title}</Link></li>)}</ul>
            </>
          )}
        </div>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl bg-night p-5 text-white">
            <p className="font-display text-lg font-bold">{s.name}</p>
            <dl className="mt-3 space-y-2 text-sm text-white/75">{s.who_for && <div><dt className="text-white/50">Who it is for</dt><dd>{s.who_for}</dd></div>}{s.timeline && <div><dt className="text-white/50">Timeline</dt><dd>{s.timeline}</dd></div>}</dl>
            <Link href={safeHref(s.cta_href)} className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-white text-[15px] font-semibold text-ink transition hover:bg-glow">{s.cta_label || "Get started"} <ArrowRight className="size-4" aria-hidden /></Link>
          </div>
          <div className="rounded-2xl border border-line bg-white p-4"><p className="eyebrow mb-2 text-muted">More services</p><ul className="space-y-1.5 text-sm">{related.map((r) => <li key={r.slug}><Link className="text-brand hover:underline" href={`/services/${r.slug}`}>{r.name}</Link></li>)}<li><Link className="font-semibold text-brand hover:underline" href="/services">All services →</Link></li><li><Link className="text-brand hover:underline" href="/pricing">Plans and pricing</Link></li></ul></div>
        </aside>
      </div>
      <div className="wrap pb-8"><Crumbs items={[{ name: "Home", href: "/" }, { name: "Services", href: "/services" }, { name: s.name }]} /></div>
    </>
  );
}

export const revalidate = 1800;
export function generateStaticParams() {
  return []; // built on first visit, then cached
}
