import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Bot } from "lucide-react";
import { flag } from "@/features/admin/flags";
import { buildMetadata, isFilteredListing } from "@/features/seo/metadata";
import { JsonLd, breadcrumbLd, itemListLd } from "@/features/seo/jsonld";
import { Reveal } from "@/components/motion/Motion";
import { ButtonLink } from "@/components/ui/Button";
import { listCategories, listPublished, myPickSlugs } from "@/features/ventures/queries";
import { HonestNote, VentureCard } from "@/features/ventures/components/Cards";
import { InterestPicker } from "@/features/ventures/components/Public";
import { VentureArt } from "@/features/ventures/components/art";
import { cn } from "@/lib/utils";

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return buildMetadata({
    title: "Future ventures: drone delivery, dark factories and modern business systems",
    description: "Explore concepts and roadmap ideas for the next kind of business - drone delivery, dark factories, cold-chain automation, AI back offices and more - with workflows, equipment and stages explained.",
    path: "/future",
    noindex: isFilteredListing(sp),
    keywords: ["future business ideas", "drone delivery", "dark factory", "automation", "micro fulfilment"],
    kicker: "Future ventures",
  });
}

export default async function FuturePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!(await flag("ventures_public", true))) notFound();
  const sp = await searchParams;
  const cat = sp.cat && /^[a-z0-9-]+$/.test(sp.cat) ? sp.cat : undefined;
  const [cats, all, picks] = await Promise.all([listCategories(), listPublished(), myPickSlugs()]);
  const shown = cat ? all.filter((v) => v.category_slug === cat) : all;
  return (
    <div className="pb-16">
      <JsonLd data={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "Future ventures", path: "/future" }]), itemListLd("Future ventures", all.map((v) => ({ name: v.name, path: `/future/${v.slug}` })))]} />
      <section className="relative isolate overflow-hidden bg-night text-white">
        <VentureArt motif="drone" label="" className="absolute inset-0 -z-10 size-full opacity-35" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-night via-night/85 to-night/30" />
        <div className="wrap py-14 sm:py-20">
          <p className="eyebrow text-glow">Future ventures</p>
          <h1 className="mt-3 max-w-3xl font-display text-[36px] font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-6xl">
            The businesses of tomorrow, <span className="font-serif font-normal italic text-gradient">explained today.</span>
          </h1>
          <p className="mt-4 max-w-2xl text-[15px] text-white/75 sm:text-[17px]">Drones that deliver, factories that keep working after the shift ends, back offices that answer first. Every idea below shows the steps, the equipment and the honest state it is in.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <ButtonLink href="#choose" variant="light" size="lg" arrow>Choose what you care about</ButtonLink>
            {picks.length > 0 && <ButtonLink href="/future/mine" variant="glass" size="lg">My futures ({picks.length})</ButtonLink>}
          </div>
        </div>
      </section>

      <div className="wrap mt-8 space-y-12 sm:mt-10">
        <HonestNote />

        <section aria-labelledby="all-h">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <h2 id="all-h" className="font-display text-2xl font-bold tracking-tight sm:text-3xl">All ideas</h2>
            <nav aria-label="Categories" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
              <Link href="/future" className={cn("shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-medium", !cat ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink")}>Everything</Link>
              {cats.map((c) => <Link key={c.slug} href={`/future?cat=${c.slug}`} className={cn("shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-medium", cat === c.slug ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink")}>{c.name}</Link>)}
            </nav>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {shown.map((v) => <Reveal key={v.id}><VentureCard v={v} picked={picks.includes(v.slug)} /></Reveal>)}
          </div>
        </section>

        <section id="choose" className="scroll-mt-24 rounded-3xl bg-mist p-5 sm:p-8" aria-labelledby="choose-h">
          <p className="eyebrow text-brand">Make it yours</p>
          <h2 id="choose-h" className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">Which of these make you curious?</h2>
          <p className="mb-5 mt-1.5 max-w-2xl text-[14.5px] text-muted">Tick any number. We will build a page with only your picks, the related ideas next to them, and a way to ask for details and pricing.</p>
          <InterestPicker items={all} initial={picks} />
        </section>

        <section>
          <Link href="/automate-my-business" className="group flex flex-col gap-4 rounded-3xl border border-line bg-white p-6 transition hover:shadow-lift sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div className="flex items-start gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand"><Bot className="size-6" /></span>
              <div>
                <h2 className="font-display text-xl font-bold tracking-tight sm:text-2xl">Already running a business?</h2>
                <p className="mt-1 max-w-xl text-[14.5px] text-muted">Tell us what you do and where the days go. A short questionnaire turns it into an automation brief that a specialist reviews.</p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-2 text-[14px] font-semibold text-brand">Automate my business <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" /></span>
          </Link>
        </section>
      </div>
    </div>
  );
}
