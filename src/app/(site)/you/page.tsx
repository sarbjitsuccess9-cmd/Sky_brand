import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, MessageCircle, Phone, Video } from "lucide-react";
import { Img, SectionHeading } from "@/components/ui/Bits";
import { Marquee, Reveal } from "@/components/motion/Motion";
import { media } from "@/lib/media";
import { freeTrialMonths, getSetting, getSettings } from "@/lib/settings";
import { listBusinessModules, listProducts, listStorefronts } from "@/features/catalog/queries";
import { getAdvisors, getPlans, getStorePreviewStats } from "@/features/home/queries";
import { listTutorials } from "@/features/learn/queries";
import { TutorialCard } from "@/features/learn/components/TutorialCard";
import { PresenterHero } from "@/features/home/you/PresenterHero";
import { StepsStory } from "@/features/home/you/StepsStory";
import { StageEnginePreview } from "@/features/home/you/StageEnginePreview";
import { PersonaWall } from "@/features/home/you/PersonaWall";
import { BusinessExplorer } from "@/features/home/you/BusinessExplorer";
import { PlansGrid } from "@/features/home/you/PlansGrid";
import { StorefrontFeed } from "@/features/home/you/StorefrontFeed";

export const metadata: Metadata = {
  title: "YOU · Business Engine",
  description: "Turn your idea into a business in five steps — idea, domain, documents, market, orders. 3 months free.",
};

const DEMO_STORE_ID = 201; // Halo Decor — used for the live Stage ↔ Engine preview

export default async function YouPage() {
  const [modules, plans, stores, tutorials, advisors, demoProducts, demoStats, trialMonths, trialPlan, settings] = await Promise.all([
    listBusinessModules(),
    getPlans(),
    listStorefronts(5),
    listTutorials({ limit: 4 }),
    getAdvisors(3),
    listProducts({ ebVendorId: DEMO_STORE_ID, limit: 4 }),
    getStorePreviewStats(DEMO_STORE_ID),
    freeTrialMonths(),
    getSetting("trial_plan", "growth"),
    getSettings(),
  ]);
  const advisorPhotos = [media.people.advisor1, media.people.advisor2, media.people.advisor3];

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

      <div className="space-y-16 pt-14 sm:space-y-20 sm:pt-16">
        {/* Five steps */}
        <section className="wrap">
          <SectionHeading eyebrow="The Business Engine" title="Five steps. Then it's" accent="real." description="No forms, no jargon. Each step asks one thing — and a human finishes anything you skip." />
          <StepsStory />
        </section>

        {/* Stage ↔ Engine */}
        <Reveal as="section" className="wrap">
          <SectionHeading eyebrow="Stage ↔ Engine" title="One business, two" accent="faces." description="Stage is the storefront your customers visit. Engine is where you run brand, products, suppliers, documents and orders — drag, drop, done." />
          <StageEnginePreview products={demoProducts} stats={demoStats} slug="halo-decor" hero={media.banner.pedestal} />
        </Reveal>

        {/* Personas */}
        <section className="wrap">
          <div className="mb-8 grid gap-6 lg:grid-cols-[1.3fr_1fr] lg:items-end">
            <h2 className="font-display text-[34px] font-extrabold leading-[1.02] tracking-[-0.035em] sm:text-5xl">
              For everyone stuck between the life they have and the life they <span className="font-serif font-normal italic text-brand">planned.</span>
            </h2>
            <p className="text-[15px] leading-relaxed text-muted">
              Most people don&apos;t lack ideas. They lack a starting line that fits around a job, a family, a degree or a quiet month. This is that starting line.
            </p>
          </div>
          <PersonaWall />
        </section>

        {/* Business explorer */}
        <Reveal as="section" className="wrap">
          <SectionHeading eyebrow={`${modules.length} business types`} title="What will you" accent="build?" description="Pick a type to open the wizard pre-set for it — or start from your own idea." />
          <BusinessExplorer modules={modules} />
        </Reveal>

        {/* Plans */}
        <section id="plans" className="wrap scroll-mt-32">
          <SectionHeading eyebrow="Entrepreneur plan" title="Start free. Pay when it's" accent="working." description={`Every new business gets ${trialMonths} months of the full plan — no card, no catch.`} />
          <PlansGrid plans={plans} trialPlan={trialPlan} trialMonths={trialMonths} />
        </section>

        {/* Live storefronts */}
        <Reveal as="section" className="wrap">
          <SectionHeading eyebrow="Live on Sky" title="Businesses like" accent="yours." description="Learn from founders who started where you are — open their stores, see what they sell." href="/shop" hrefLabel="Shop them all" />
          <StorefrontFeed stores={stores} />
        </Reveal>

        {/* Advisor */}
        <section className="wrap">
          <div className="relative isolate overflow-hidden rounded-3xl bg-night p-7 text-white sm:p-10 lg:p-12">
            <div className="absolute -right-20 -top-20 -z-10 size-96 rounded-full bg-brand/30 blur-[100px]" />
            <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-center">
              <div>
                <p className="eyebrow text-glow">Humans, not tickets</p>
                <h2 className="mt-2 font-display text-[32px] font-extrabold leading-[1.04] tracking-tight sm:text-[44px]">
                  Stuck on a form? Talk to a person — <span className="font-serif font-normal italic text-gradient">today.</span>
                </h2>
                <p className="mt-3 max-w-lg text-[15px] text-white/70">
                  Every business gets an advisor for launch, compliance and growth. Book a call or video, or just text — whatever fits around your day.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link href="/start" className="inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-sm font-semibold shadow-glow transition hover:bg-brand-600">
                    <Video className="size-4" /> Book a free call
                  </Link>
                  <span className="inline-flex h-12 items-center gap-2 rounded-full border border-white/20 px-5 text-sm">
                    <Phone className="size-4 text-glow" /> {settings.support_phone}
                  </span>
                  <span className="inline-flex h-12 items-center gap-2 rounded-full border border-white/20 px-5 text-sm">
                    <MessageCircle className="size-4 text-glow" /> WhatsApp {settings.support_whatsapp}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {advisors.map((a, k) => (
                  <div key={a.id} className="group overflow-hidden rounded-2xl bg-white/5 ring-1 ring-white/10">
                    <div className="aspect-[4/5] overflow-hidden">
                      <Img src={advisorPhotos[k] ?? media.people.advisor1} alt={a.name} className="size-full transition-transform duration-700 group-hover:scale-110" />
                    </div>
                    <div className="p-3">
                      <p className="truncate text-[13px] font-semibold">{a.name}</p>
                      <p className="line-clamp-2 text-[11px] text-white/55">{a.specialization}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Tutorials */}
        <Reveal as="section" className="wrap">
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
            <video className="absolute inset-0 -z-20 size-full object-cover opacity-40 transition-transform duration-[2s] group-hover:scale-105" src={media.video.city.src} poster={media.video.city.poster} autoPlay muted loop playsInline preload="metadata" />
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
