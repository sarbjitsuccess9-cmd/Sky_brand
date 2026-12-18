import type { Metadata } from "next";
import { formatINR } from "@/lib/format";
import { lowestPlanPrice } from "@/features/seo/pricingLd";
import { listEnginePlans } from "@/features/home/plans";
import { buildMetadata } from "@/features/seo/metadata";
import { LazyVideo } from "@/components/ui/LazyVideo";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Img, SectionHeading } from "@/components/ui/Bits";
import { Marquee } from "@/components/motion/Motion";
import { Reveal } from "@/components/motion/Reveal";
import { media } from "@/lib/media";
import { freeTrialMonths, getSetting } from "@/lib/settings";
import { listBusinessModules, listProducts, listStorefronts } from "@/features/catalog/queries";
import { getPlans, getStorePreviewStats } from "@/features/home/queries";
import { listTutorials } from "@/features/learn/queries";
import { TutorialCard } from "@/features/learn/components/TutorialCard";
import { PresenterHero } from "@/features/home/you/PresenterHero";
import { StepsStory } from "@/features/home/you/StepsStory";
import { StageEnginePreview } from "@/features/home/you/StageEnginePreview";
import { PersonaWall } from "@/features/home/you/PersonaWall";
import { BusinessExplorer } from "@/features/home/you/BusinessExplorer";
import { PlansGrid } from "@/features/home/you/PlansGrid";
import { StorefrontFeed } from "@/features/home/you/StorefrontFeed";
import { ExpertsShowcase } from "@/features/experts/components/ExpertsShowcase";
import { flag } from "@/features/admin/flags";
import { FutureTeaser } from "@/features/ventures/components/Cards";
import { BecomeInfluencerBanner } from "@/features/influencers/components/BecomeInfluencerBanner";
import { IdeasServicesDuo } from "@/features/intent/components/IdeasServicesDuo";
import { ideasForHome } from "@/features/intent/queries";
import { listSectors } from "@/features/business/queries";
import { TestimonialsSection } from "@/features/business/components/Testimonials";

export async function generateMetadata(): Promise<Metadata> {
  const plans = await listEnginePlans();
  const from = lowestPlanPrice(plans);
  return buildMetadata({
    title: "YOU: turn your idea into a business with the Business Engine",
    description: `Turn your idea into a business in five steps: idea, domain, documents, market and orders. ${from ? `Plans from ${formatINR(from)} a month plus GST, with free months on some plans.` : "See the plans and what each unlocks."}`,
    path: "/you", kicker: "Business Engine",
  });
}

const DEMO_STORE_ID = 201; // Halo Decor — used for the live Stage ↔ Engine preview

export default async function YouPage() {
  const [modules, plans, stores, tutorials, demoProducts, demoStats, trialMonths, trialPlan, ideaCards, sectors] = await Promise.all([
    listBusinessModules(),
    getPlans(),
    listStorefronts(5),
    listTutorials({ limit: 4 }),
    listProducts({ ebVendorId: DEMO_STORE_ID, limit: 4 }),
    getStorePreviewStats(DEMO_STORE_ID),
    freeTrialMonths(),
    getSetting("trial_plan", "ignite"),
    ideasForHome(4),
    listSectors(),
  ]);
  const sectorCount = sectors.length;

  return (
    <div className="pb-16">
      <PresenterHero />

      {/* Kinetic promise strip */}
      <div className="border-y border-white/10 bg-ink py-4 text-white">
        <Marquee speed={38}>
          {["Your idea", "Your domain", "Your documents", "Your market", "Your orders", "Your name on the door"].map((w) => (
            <span key={w} className="flex items-center gap-10 whitespace-nowrap px-5 font-display text-2xl font-extrabold uppercase tracking-tight sm:text-3xl">
              {w} <span className="text-glow">✦</span>
            </span>
          ))}
        </Marquee>
      </div>

      {/* Flex column: intent re-orders these blocks with CSS (data-sec, src/features/intent/config.ts). */}
      <div className="ix-col gap-16 pt-14 sm:gap-24 sm:pt-20">
        <section className="wrap"><BecomeInfluencerBanner variant="you" /></section>

        {(await flag("ventures_public", true)) && <FutureTeaser />}

        {/* Five steps */}
        <section data-sec="steps" className="wrap">
          <SectionHeading eyebrow="The Business Engine" title="Five steps. Then it's" accent="real." description="No forms, no jargon. Each step asks one thing — and a human finishes anything you skip." />
          <StepsStory />
        </section>

        {/* Stage ↔ Engine */}
        <Reveal as="section" data-sec="stage" className="wrap">
          <SectionHeading eyebrow="Stage ↔ Engine" title="One business, two" accent="faces." description="Stage is the storefront your customers visit. Engine is where you run brand, products, suppliers, documents and orders — drag, drop, done." />
          <StageEnginePreview products={demoProducts} stats={demoStats} slug="halo-decor" hero={media.banner.pedestal} />
        </Reveal>

        {/* Personas */}
        <section data-sec="personas" className="wrap">
          <div className="mb-8 grid gap-6 lg:grid-cols-[1.3fr_1fr] lg:items-end">
            <h2 className="mag-title">
              For everyone stuck between the life they have and the life they <span className="mag-accent">planned.</span>
            </h2>
            <p className="mag-lede text-muted">
              Most people don&apos;t lack ideas. They lack a starting line that fits around a job, a family, a degree or a quiet month. This is that starting line.
            </p>
          </div>
          <PersonaWall />
        </section>

        {/* Business explorer */}
        <Reveal as="section" data-sec="build" className="wrap">
          <SectionHeading eyebrow={`${modules.length} business types`} title="What will you" accent="build?" description="Pick a type to open the wizard pre-set for it — or start from your own idea." />
          <BusinessExplorer modules={modules} />
        </Reveal>

        {/* Ideas & services doors */}
        <section data-sec="duo" className="wrap">
          <IdeasServicesDuo ideas={ideaCards} sectors={sectorCount} />
        </section>

        {/* Plans */}
        <section id="plans" data-sec="plans" className="wrap scroll-mt-32">
          <SectionHeading eyebrow="Entrepreneur plan" title="Start free. Pay when it's" accent="working." description={`Every new business gets ${trialMonths} months of the full plan — no card, no catch.`} />
          <PlansGrid plans={plans} trialPlan={trialPlan} trialMonths={trialMonths} />
          <p className="mt-5 text-center text-[14px] text-muted">Every plan with its price and what it unlocks: <Link href="/pricing" className="font-semibold text-brand hover:underline">see the full pricing</Link> · <Link href="/why-sky-brand" className="font-semibold text-brand hover:underline">why Sky Brand</Link> · <Link href="/compare" className="font-semibold text-brand hover:underline">compare with directories</Link></p>
        </section>

        {/* Live storefronts */}
        <Reveal as="section" data-sec="live" className="wrap">
          <SectionHeading eyebrow="Live on Sky" title="Businesses like" accent="yours." description="Learn from founders who started where you are — open their stores, see what they sell." href="/shop" hrefLabel="Shop them all" />
          <StorefrontFeed stores={stores} />
        </Reveal>

        <div data-sec="testimonials" className="empty:hidden"><TestimonialsSection on="you" /></div>

        {/* Experts — real people, every speciality */}
        <ExpertsShowcase />

        {/* Tutorials */}
        <Reveal as="section" data-sec="school" className="wrap">
          <SectionHeading eyebrow="Founder school" title="Learn what they're doing —" accent="and what you can do too." href="/learn" hrefLabel="All lessons" />
          <div className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
            {tutorials.map((t) => (
              <div key={t.id} className="w-[80%] shrink-0 snap-start sm:w-auto">
                <TutorialCard t={t} />
              </div>
            ))}
          </div>
        </Reveal>

        {/* Final CTA */}
        <section className="wrap">
          <Link href="/start" className="group relative isolate flex min-h-[340px] flex-col items-center justify-center overflow-hidden rounded-3xl bg-night px-6 py-14 text-center text-white">
            <LazyVideo className="absolute inset-0 -z-20 size-full object-cover opacity-40 transition-transform duration-[2s] group-hover:scale-105" src={media.video.city.src} poster={media.video.city.poster} />
            <div className="absolute inset-0 -z-10 bg-gradient-to-t from-night via-night/60 to-brand/30" />
            <p className="eyebrow text-glow">One click ahead</p>
            <h2 className="mt-3 max-w-3xl font-display text-[38px] font-extrabold leading-[1] tracking-[-0.04em] sm:text-6xl">
              Turn your idea into a <span className="font-serif font-normal italic text-gradient">business.</span>
            </h2>
            <p className="mt-4 max-w-xl text-[15px] text-white/70">You wanna build a business, work with one, or automate one — offline and online. We&apos;re here.</p>
            <span className="mt-8 inline-flex h-13 items-center gap-2 rounded-full bg-white px-7 text-[15px] font-semibold text-ink transition group-hover:bg-glow">
              Start now — {trialMonths} months free <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </span>
          </Link>
        </section>
      </div>
    </div>
  );
}

// Public page: built once and shared by every visitor (ISR), refreshed in the background every 600s and right away when staff edit it
// (revalidatePath in the admin actions / src/lib/publicCache.ts). Must stay free of cookies()/headers(): personal bits belong in client islands.
export const revalidate = 600;
