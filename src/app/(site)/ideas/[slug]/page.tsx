import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Clock3, Rocket, Wallet } from "lucide-react";
import { buildMetadata } from "@/features/seo/metadata";
import { JsonLd, breadcrumbLd } from "@/features/seo/jsonld";
import { Md } from "@/features/seo/markdown";
import { Img } from "@/components/ui/Bits";
import { Kicker } from "@/components/ui/Editorial";
import { formatInvestment } from "@/features/business/format";
import { getIdea, listIdeas, AUDIENCES } from "@/features/intent/queries";

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return []; // built on first request, then cached (ISR)
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const idea = await getIdea(slug);
  if (!idea) return { title: "Idea not found", robots: { index: false } };
  return buildMetadata({ title: idea.seo_title || `${idea.title}: a business idea for India`, description: idea.seo_description || idea.summary, path: `/ideas/${idea.slug}`, image: idea.image, kicker: "Business idea" });
}

// /ideas/[slug] — one idea: what it is, what it costs, the first three steps, and where to go next. Cached (ISR); nothing personal.
export default async function IdeaPage({ params }: Props) {
  const { slug } = await params;
  const idea = await getIdea(slug);
  if (!idea) notFound();
  const more = (await listIdeas()).filter((i) => i.slug !== idea.slug && i.audience === idea.audience).slice(0, 3);
  const aud = AUDIENCES.find((a) => a.key === idea.audience)?.label ?? "Business idea";
  return (
    <>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Business ideas", path: "/ideas" }, { name: idea.title, path: `/ideas/${idea.slug}` }])} />
      <section className="relative isolate overflow-hidden bg-night text-white">
        <Img src={idea.image} alt="" className="absolute inset-0 -z-20 size-full opacity-35" loading="eager" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-night via-night/80 to-night/40" />
        <div className="wrap py-14 sm:py-20 lg:py-24">
          <nav aria-label="Breadcrumb" className="text-[13px] text-white/60"><Link href="/ideas" className="hover:text-white">Business ideas</Link> / {aud}</nav>
          <Kicker dark className="mt-6">{aud}</Kicker>
          <h1 className="mag-display mt-4 max-w-4xl !text-[clamp(34px,5.5vw,68px)]">{idea.title}</h1>
          <p className="mag-lede mt-5 max-w-2xl text-white/75">{idea.summary}</p>
          <div className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-[14px] text-white/80">
            <span className="inline-flex items-center gap-2"><Wallet className="size-4 text-glow" /> {formatInvestment(idea.investment_min, idea.investment_max)} to begin</span>
            {idea.effort && <span className="inline-flex items-center gap-2"><Clock3 className="size-4 text-glow" /> {idea.effort.replace("-", " ")}</span>}
          </div>
        </div>
      </section>

      <div className="wrap grid gap-12 py-14 sm:py-20 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="max-w-2xl">
          {idea.first_steps.length > 0 && (
            <section>
              <Kicker>Your first steps</Kicker>
              <h2 className="mag-title mt-3 !text-[clamp(26px,3vw,38px)]">Start <span className="mag-accent">this week</span></h2>
              <ol className="mt-6 space-y-4">
                {idea.first_steps.map((s, i) => (
                  <li key={s} className="flex gap-4 rounded-2xl border border-line p-4">
                    <span className="mag-figure !text-[34px] text-brand/30">{String(i + 1).padStart(2, "0")}</span>
                    <span className="pt-1 text-[16px] leading-snug">{s}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {idea.body && <Md source={idea.body} className="mt-12" />}
          <p className="mt-10 text-[13px] text-muted">Costs are a guide, not a quote: they change with city, scale and supplier. Check licences and tax rules with an expert before you spend.</p>
        </div>
        <aside className="space-y-4 lg:sticky lg:top-28 lg:self-start">
          <div className="rounded-3xl bg-night p-6 text-white">
            <p className="font-display text-xl font-bold">Ready to try it?</p>
            <p className="mt-2 text-sm text-white/70">Open a store for this idea with the Business Engine.</p>
            <Link href={idea.business_type ? `/start?type=${encodeURIComponent(idea.business_type)}` : "/start"} className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-white text-[15px] font-semibold text-ink transition hover:bg-glow"><Rocket className="size-4" /> Start this business</Link>
            {idea.business_type && <Link href={`/business/${idea.business_type}`} className="mt-3 block text-center text-sm font-semibold text-glow hover:underline">See the full playbook</Link>}
          </div>
          <div className="rounded-3xl border border-line p-6 text-[14px]">
            <p className="font-display text-lg font-bold">Need a hand?</p>
            <ul className="mt-3 space-y-2">
              <li><Link href="/services" className="text-brand hover:underline">Services: licences, GST, branding</Link></li>
              <li><Link href="/experts" className="text-brand hover:underline">Talk to an expert</Link></li>
              <li><Link href="/learn" className="text-brand hover:underline">Learn it first</Link></li>
            </ul>
          </div>
        </aside>
      </div>

      {more.length > 0 && (
        <section className="wrap pb-20">
          <h2 className="mag-title !text-[clamp(24px,3vw,36px)]">More like this</h2>
          <ul className="mt-6 grid gap-3 sm:grid-cols-3">
            {more.map((m) => (
              <li key={m.slug}>
                <Link href={`/ideas/${m.slug}`} className="group block h-full rounded-2xl border border-line p-5 transition hover:-translate-y-1 hover:shadow-lift">
                  <span className="font-display text-[17px] font-bold">{m.title}</span>
                  <span className="mt-2 line-clamp-2 block text-[14px] text-muted">{m.summary}</span>
                  <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand">Read <ArrowRight className="size-4 transition group-hover:translate-x-1" /></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export const revalidate = 600;
