import Link from "next/link";
import { ArrowUpRight, Bot, Coins, GraduationCap, Megaphone, Rocket, Store } from "lucide-react";
import { Reveal } from "@/components/motion/Motion";
import { media } from "@/lib/media";

const SERVICES = [
  { icon: Rocket, n: "01", title: "Build", body: "Brand name, logo, GST and incorporation — filed with a CA while you sleep.", href: "/start", tags: ["Wizard", "Docs", "Logo"] },
  { icon: Store, n: "02", title: "Sell", body: "A storefront on day one, plus Amazon, Flipkart, Meesho and ONDC from one inbox.", href: "/you", tags: ["Storefront", "Marketplaces"] },
  { icon: Bot, n: "03", title: "Automate", body: "Orders, stock, invoices and supplier POs that run themselves — online and offline.", href: "/you", tags: ["Ops", "Invoices", "POs"] },
  { icon: GraduationCap, n: "04", title: "Learn", body: "Short courses and live cohorts from founders running real companies this quarter.", href: "/learn", tags: ["Courses", "Cohorts"] },
  { icon: Coins, n: "05", title: "Fund", body: "MUDRA, SIDBI, PMEGP and bank loans — prepared and tracked by our funding desk.", href: "/learn/funding-for-small-business", tags: ["Loans", "Subsidy"] },
  { icon: Megaphone, n: "06", title: "Grow", body: "Ads, affiliates and a dedicated advisor who knows your numbers by name.", href: "/you#plans", tags: ["Ads", "Affiliates"] },
];

/** Dark "how we help" cards with glow, over a muted workspace video. */
export function HelpServices() {
  return (
    <section className="relative isolate overflow-hidden rounded-3xl bg-night px-5 py-12 text-white sm:px-10 sm:py-14">
      <video
        className="absolute inset-0 -z-20 size-full object-cover opacity-25"
        src={media.video.workspace.src}
        poster={media.video.workspace.poster}
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-night/70 via-night/85 to-night" />
      <div className="absolute -right-32 top-0 -z-10 size-[460px] rounded-full bg-violet/25 blur-[120px]" />
      <div className="absolute -left-32 bottom-0 -z-10 size-[460px] rounded-full bg-brand/30 blur-[120px]" />

      <div className="mb-8 flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="eyebrow text-glow">How we help you</p>
          <h2 className="mt-2 max-w-2xl font-display text-[32px] font-extrabold leading-[1.02] tracking-tight sm:text-5xl">
            You wanna build it, run it, automate it — <span className="font-serif font-normal italic text-gradient">we&apos;re here.</span>
          </h2>
        </div>
        <Link href="/you" className="group inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-ink transition hover:bg-glow">
          See the Business Engine <ArrowUpRight className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </Link>
      </div>

      <div className="no-scrollbar -mx-5 flex snap-x gap-3 overflow-x-auto px-5 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0 lg:grid-cols-3">
        {SERVICES.map(({ icon: Icon, n, title, body, href, tags }, k) => (
          <Reveal key={title} delay={k * 0.06} className="w-[82%] shrink-0 snap-start sm:w-auto">
            <Link
              href={href}
              className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] p-6 backdrop-blur transition-all duration-500 hover:-translate-y-1 hover:border-brand/60 hover:bg-white/[0.07] hover:shadow-[0_0_0_1px_rgb(20_99_255/0.4),0_30px_60px_-20px_rgb(20_99_255/0.6)]"
            >
              <span className="absolute -right-10 -top-10 size-40 rounded-full bg-brand/0 blur-3xl transition-all duration-700 group-hover:bg-brand/40" />
              <div className="relative flex items-start justify-between">
                <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-brand to-glow shadow-glow transition-transform duration-500 group-hover:rotate-[-8deg] group-hover:scale-110">
                  <Icon className="size-6" />
                </span>
                <span className="font-display text-5xl font-extrabold text-white/[0.07] transition-colors group-hover:text-white/15">{n}</span>
              </div>
              <h3 className="relative mt-5 font-display text-2xl font-bold">{title}</h3>
              <p className="relative mt-1.5 text-[14px] leading-relaxed text-white/65">{body}</p>
              <div className="relative mt-auto flex items-center justify-between pt-5">
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((t) => (
                    <span key={t} className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[11px] text-white/70 ring-1 ring-white/10">{t}</span>
                  ))}
                </div>
                <ArrowUpRight className="size-5 text-white/40 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-glow" />
              </div>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
