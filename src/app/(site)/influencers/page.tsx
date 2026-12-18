import type { Metadata } from "next";
import { buildMetadata } from "@/features/seo/metadata";
import Link from "next/link";
import { ArrowRight, BadgeCheck, CheckCircle2, ClipboardCheck, Film, IndianRupee, Megaphone, MousePointerClick, ShieldCheck, UserPlus } from "lucide-react";
import { Reveal } from "@/components/motion/Reveal";
import { EmptyState, SectionHeading } from "@/components/ui/Bits";
import { formatINR } from "@/lib/format";
import { getSession } from "@/lib/session";
import { BANDS, LANGUAGES, NICHES, PLATFORMS } from "@/features/influencers/config";
import { directory, directoryStates, featuredCreators, programmeStats } from "@/features/influencers/queries";
import { CreatorCard } from "@/features/influencers/components/Bits";
import { DirectoryFilters } from "@/features/influencers/components/DirectoryFilters";
import { GuideCards } from "@/features/influencers/components/GuideCards";

export const metadata: Metadata = buildMetadata({
  title: "Creators and influencers: work with brands, or hire one",
  description: "Make videos for brands and get paid, or hire verified Indian creators on Instagram, YouTube, Facebook and more to introduce your products to their audience.",
  path: "/influencers", kicker: "Creators",
});

const STEPS = [
  { icon: UserPlus, t: "Apply", d: "Share your channels, topics and prices. Takes five minutes." },
  { icon: BadgeCheck, t: "Get approved", d: "Our team checks your profile within two working days." },
  { icon: Megaphone, t: "Pick campaigns", d: "Brands send you briefs. Accept, or quote your own price." },
  { icon: Film, t: "Publish videos", d: "Upload your video or link. Brands can ask for up to two rounds of changes." },
  { icon: IndianRupee, t: "Get paid", d: "The brand's money is held by Sky. Approved work is paid to your UPI or bank." },
];
const EXAMPLES = [
  { who: "Nano creator", sub: "6K followers · Instagram", what: "2 reels + 3 story sets for a home-decor brand", pay: 6500, note: "Per-reel from ₹2,500" },
  { who: "Mid creator", sub: "120K followers · YouTube + Instagram", what: "1 review video + 2 reels for a gadget brand", pay: 38000, note: "Long video from ₹18,000" },
  { who: "Performance creator", sub: "45K followers · Facebook", what: "10% commission on every sale through your link", pay: 14000, note: "Example: 28 sales of ₹5,000" },
];

type SP = { q?: string; platform?: string; niche?: string; language?: string; band?: string; state?: string; verified?: string; sort?: string };

export default async function InfluencersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const pick = <T extends { slug: string }>(list: readonly T[], v?: string) => (list.some((x) => x.slug === v) ? v : undefined);
  const [session, stats, states, featured, creators] = await Promise.all([
    getSession(),
    programmeStats(),
    directoryStates(),
    featuredCreators(4),
    directory({
      q: sp.q?.slice(0, 60),
      platform: pick(PLATFORMS, sp.platform),
      niche: pick(NICHES, sp.niche),
      language: pick(LANGUAGES, sp.language),
      band: pick(BANDS, sp.band),
      state: sp.state?.slice(0, 60),
      verified: sp.verified === "1",
      sort: sp.sort,
    }),
  ]);
  const hireHref = session?.role === "entrepreneur" ? "/engine/influencers" : session?.role === "vendor" || session?.role === "retailer" ? "/seller/influencers" : "/login?as=business&next=/engine/influencers";
  const filtered = Object.values(sp).some(Boolean);

  return (
    <div className="pb-20">
      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-night text-white">
        <div className="absolute inset-0 -z-10 grid-lines-dark opacity-40" />
        <div className="pointer-events-none absolute -right-24 -top-24 -z-10 size-[420px] rounded-full bg-violet/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 left-10 -z-10 size-[380px] rounded-full bg-brand/30 blur-3xl" />
        <div className="wrap grid gap-10 py-14 sm:py-20 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <Reveal>
            <p className="eyebrow text-glow">Sky creators</p>
            <h1 className="mt-3 font-display text-[40px] font-extrabold leading-[1.02] tracking-[-0.035em] sm:text-[60px]">
              Make videos. Grow brands. <span className="font-serif font-normal italic text-glow">Get paid.</span>
            </h1>
            <p className="mt-4 max-w-xl text-[16px] leading-relaxed text-white/75">
              Sky connects India&apos;s creators with real brands — fixed fees, commissions per sale, and payouts held safely until the work is approved.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/influencers/apply" className="inline-flex h-13 items-center gap-2 rounded-full bg-brand px-7 text-[15px] font-semibold shadow-glow transition hover:bg-brand-600 active:scale-95">Become an influencer <ArrowRight className="size-4" /></Link>
              <Link href={hireHref} className="inline-flex h-13 items-center gap-2 rounded-full border border-white/25 px-7 text-[15px] font-semibold transition hover:bg-white/10 active:scale-95">Hire a creator</Link>
            </div>
            <dl className="mt-9 grid max-w-md grid-cols-3 gap-4 border-t border-white/10 pt-6">
              {[[stats.creators, "approved creators"], [stats.campaigns, "campaigns briefed"], [stats.paid ? formatINR(stats.paid) : "₹0", "paid to creators"]].map(([n, l]) => (
                <div key={String(l)}><dt className="font-display text-[26px] font-extrabold tabular-nums">{n}</dt><dd className="text-[12px] text-white/60">{l}</dd></div>
              ))}
            </dl>
          </Reveal>
          <Reveal delay={0.1} className="grid grid-cols-2 gap-3">
            {featured.slice(0, 4).map((c, i) => (
              <div key={c.id} className={i % 2 ? "mt-6" : ""}><CreatorCard c={c} dark /></div>
            ))}
          </Reveal>
        </div>
      </section>

      {/* How it works */}
      <section className="wrap pt-14">
        <SectionHeading eyebrow="How it works" title="From first post to" accent="first payout" />
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {STEPS.map(({ icon: Icon, t, d }, i) => (
            <Reveal as="li" key={t} delay={i * 0.06} className="relative rounded-2xl border border-line bg-white p-5">
              <span className="absolute right-4 top-3 font-display text-[40px] font-extrabold leading-none text-brand/10">{i + 1}</span>
              <span className="grid size-11 place-items-center rounded-xl bg-brand/10 text-brand"><Icon className="size-5" /></span>
              <h3 className="mt-3 font-display text-[16px] font-bold">{t}</h3>
              <p className="mt-1 text-[13.5px] leading-snug text-muted">{d}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      {/* Earnings */}
      <section className="wrap pt-14">
        <SectionHeading eyebrow="What creators earn" title="Real brands, real" accent="rupees" description="Illustrative examples based on typical rate cards. You set your own prices; Sky keeps a small fee from each payout." />
        <div className="grid gap-3 md:grid-cols-3">
          {EXAMPLES.map((x, i) => (
            <Reveal key={x.who} delay={i * 0.07} className="rounded-3xl bg-gradient-to-br from-brand-50 via-white to-brand-100 p-6 ring-1 ring-brand/10">
              <p className="eyebrow text-brand">{x.who}</p>
              <p className="mt-1 text-[12px] text-muted">{x.sub}</p>
              <p className="mt-4 font-display text-[34px] font-extrabold tracking-tight">{formatINR(x.pay)}</p>
              <p className="mt-1 text-[14px] text-ink/80">{x.what}</p>
              <p className="mt-3 inline-flex items-center gap-1.5 text-[12px] font-semibold text-ok"><CheckCircle2 className="size-4" /> {x.note}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Directory */}
      <section id="creators" className="wrap scroll-mt-24 pt-14">
        <SectionHeading eyebrow="Creator directory" title="Find the right" accent="voice" description="Only creators approved by Sky are listed. Contact goes through briefs and Sky's team — never personal phone numbers or email." />
        <DirectoryFilters states={states} />
        <div className="mt-5">
          {creators.length === 0 ? (
            <EmptyState icon={<MousePointerClick className="size-6" />} title="No creators match yet" body={filtered ? "Try removing a filter — or ask Sky's influencer manager to find someone for you." : "Be the first creator in the directory."} action={<Link href="/influencers/apply" className="inline-flex h-11 items-center rounded-full bg-brand px-5 text-sm font-semibold text-white">Apply as a creator</Link>} />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {creators.map((c, i) => (
                <Reveal key={c.id} delay={Math.min(i, 8) * 0.04} y={16}><CreatorCard c={c} /></Reveal>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* For brands */}
      <section className="mt-16 bg-mist py-14">
        <div className="wrap">
          <SectionHeading eyebrow="For brands" title="Make videos to grow" accent="your brand" description="Free guides — no sign-up needed. When you're ready, brief a creator in two minutes and pay into Sky's hold." />
          <GuideCards />
          <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-white p-4 text-[14px]">
            <ShieldCheck className="size-5 text-ok" />
            <span className="flex-1 basis-60">Every paid post carries #ad / #paidpartnership. Read the <Link href="/influencers/guidelines" className="font-semibold text-brand underline-offset-2 hover:underline">content guidelines</Link>.</span>
            <Link href={hireHref} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-ink px-5 text-[13px] font-semibold text-white"><ClipboardCheck className="size-4" /> Brief a creator</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
