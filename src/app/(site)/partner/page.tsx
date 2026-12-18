import type { Metadata } from "next";
import { buildMetadata } from "@/features/seo/metadata";
import Link from "next/link";
import { ArrowRight, Check, FileSignature, Headset, PhoneCall, Rocket } from "lucide-react";
import { Img, SectionHeading } from "@/components/ui/Bits";
import { Reveal } from "@/components/motion/Reveal";
import { media } from "@/lib/media";
import { getSettings } from "@/lib/settings";
import { PartnerForm } from "@/features/home/components/PartnerForm";

export const metadata: Metadata = buildMetadata({
  title: "Work with Sky Brand: sell, distribute, franchise or partner",
  description: "Sell, distribute, franchise, white-label, earn as an affiliate or invest with Sky Brand. Choose a track and talk to our partnerships team about how to start.",
  path: "/partner", kicker: "Partner",
});

const TRACKS = [
  { key: "seller", title: "Sell on Sky Brand", img: media.wizard.market, line: "List once, sell to 48 cities and every marketplace.", points: ["Storefront + marketplace listing", "Payments in 2 days", "Shipping labels & pickup"] },
  { key: "distributor", title: "Become a distributor", img: media.people.distributor, line: "Exclusive territories with tiered margins.", points: ["Territory protection", "Credit lines up to ₹25L", "Demand from our marketplace"] },
  { key: "franchise", title: "Open a franchise", img: media.banner.handshake, line: "Proven store formats for EV, wellness and home.", points: ["Site selection help", "Training & launch kit", "Royalty from 4%"] },
  { key: "white_label", title: "White label & OEM", img: media.banner.privateLabel, line: "Your logo on proven products — from 100 units.", points: ["400+ ready formulations", "21-day lead time", "Packaging design included"] },
  { key: "affiliate", title: "Affiliate partner", img: media.banner.affiliate, line: "Share what you love. Earn on every order for 12 months.", points: ["Up to 22% commission", "Weekly UPI payouts", "Ready-made creatives"] },
  { key: "investor", title: "Invest with us", img: media.people.investor, line: "Back founders, franchises and green assets.", points: ["Curated deal flow", "Quarterly reporting", "Co-invest from ₹5L"] },
];

const HOW = [
  { icon: Rocket, title: "Apply", body: "Two minutes — tell us who you are and what you want to build." },
  { icon: PhoneCall, title: "Talk", body: "A partnerships manager calls within one working day." },
  { icon: FileSignature, title: "Sign", body: "Clear agreement, e-signed. Onboarding plan for your first 30 days." },
  { icon: Headset, title: "Go live", body: "Your dashboard, your team contact and your first orders." },
];

const FAQ = [
  ["Is there a fee to become a seller?", "Business Engine plans are priced per month and some include free months — see the pricing page for the current numbers. Your store, products and orders are yours from day one."],
  ["Do I need GST to partner?", "Sellers shipping across states need GST — we can register it for you in about 3 working days. Affiliates and investors don't."],
  ["How fast are payouts?", "Sellers are paid 2 days after delivery. Affiliates are paid every Friday to UPI."],
  ["Can I partner from outside India?", "Yes. We work with partners in the UAE, Singapore and the UK, and handle IEC, HSN and export paperwork for Indian sellers."],
];

export default async function PartnerPage({ searchParams }: { searchParams: Promise<{ interest?: string }> }) {
  const [{ interest }, s] = await Promise.all([searchParams, getSettings()]);
  return (
    <div className="space-y-16 pb-16 pt-4 lg:pt-6">
      {/* Hero */}
      <section className="wrap">
        <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
          <div className="relative flex flex-col justify-between overflow-hidden rounded-3xl bg-night p-7 text-white sm:p-10 lg:min-h-[520px]">
            <div className="absolute -left-24 -top-24 size-80 rounded-full bg-brand/40 blur-[110px]" />
            <div className="relative">
              <p className="eyebrow text-glow">Work with us</p>
              <h1 className="mt-3 font-display text-[40px] font-extrabold leading-[1] tracking-[-0.04em] sm:text-[56px]">
                Grow with a platform that grows <span className="font-serif font-normal italic text-gradient">with you.</span>
              </h1>
              <p className="mt-4 max-w-md text-[15px] text-white/70">
                Sellers, distributors, franchise owners, manufacturers, creators and investors — one partner team, one dashboard, one promise: we win when you do.
              </p>
            </div>
            <div className="relative mt-8">
              <div className="grid grid-cols-3 gap-3">
                {[
                  ["1,240+", "Partners"],
                  ["48", "Cities same-day"],
                  ["2 days", "Payout cycle"],
                ].map(([v, l]) => (
                  <div key={l} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
                    <p className="font-display text-2xl font-extrabold">{v}</p>
                    <p className="text-[12px] text-white/55">{l}</p>
                  </div>
                ))}
              </div>
              <a href="#apply" className="group mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-sm font-semibold shadow-glow transition hover:bg-brand-600">
                Apply in two minutes <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
              </a>
            </div>
          </div>
          <div className="grid grid-cols-2 grid-rows-2 gap-4">
            <div className="group relative row-span-2 overflow-hidden rounded-3xl">
              <Img src={media.banner.handshake} alt="" className="absolute inset-0 size-full transition-transform duration-700 group-hover:scale-110" />
            </div>
            <div className="group relative min-h-[180px] overflow-hidden rounded-3xl">
              <Img src={media.banner.b2bWarehouse} alt="" className="absolute inset-0 size-full transition-transform duration-700 group-hover:scale-110" />
            </div>
            <div className="group relative min-h-[180px] overflow-hidden rounded-3xl">
              <Img src={media.banner.privateLabel} alt="" className="absolute inset-0 size-full transition-transform duration-700 group-hover:scale-110" />
            </div>
          </div>
        </div>
      </section>

      {/* Tracks */}
      <section className="wrap">
        <SectionHeading eyebrow="Six ways in" title="Choose how you want to" accent="partner." />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TRACKS.map((t, k) => (
            <Reveal key={t.key} delay={(k % 3) * 0.06}>
              <div id={t.key} className="group flex h-full scroll-mt-32 flex-col overflow-hidden rounded-3xl border border-line bg-white transition-all duration-500 hover:-translate-y-1 hover:shadow-lift">
                <div className="relative aspect-[16/9] overflow-hidden">
                  <Img src={t.img} alt="" className="size-full transition-transform duration-700 group-hover:scale-110" />
                  <div className="absolute inset-0 bg-gradient-to-t from-night/70 to-transparent" />
                  <p className="absolute bottom-4 left-5 font-display text-2xl font-bold text-white">{t.title}</p>
                  <span className="absolute right-4 top-4 font-mono text-[11px] text-white/70">0{k + 1}</span>
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <p className="text-[15px] text-muted">{t.line}</p>
                  <ul className="mt-4 space-y-2">
                    {t.points.map((p) => (
                      <li key={p} className="flex items-center gap-2 text-[14px]"><Check className="size-4 text-brand" /> {p}</li>
                    ))}
                  </ul>
                  <Link href={`/partner?interest=${t.key}#apply`} scroll={false} className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand transition-all group-hover:gap-2.5">
                    Apply for this <ArrowRight className="size-4" />
                  </Link>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="wrap">
        <div className="grid gap-px overflow-hidden rounded-3xl bg-line ring-1 ring-line sm:grid-cols-2 lg:grid-cols-4">
          {HOW.map(({ icon: Icon, title, body }, k) => (
            <div key={title} className="group bg-white p-6 transition hover:bg-mist">
              <div className="flex items-center justify-between">
                <span className="grid size-11 place-items-center rounded-2xl bg-brand-50 text-brand transition group-hover:bg-brand group-hover:text-white"><Icon className="size-5" /></span>
                <span className="font-display text-4xl font-extrabold text-ink/10">0{k + 1}</span>
              </div>
              <h3 className="mt-4 font-display text-xl font-bold">{title}</h3>
              <p className="mt-1 text-sm text-muted">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Form */}
      <section id="apply" className="wrap scroll-mt-32">
        <div className="grid overflow-hidden rounded-3xl border border-line bg-white lg:grid-cols-[1fr_1.2fr]">
          <div className="relative min-h-[260px] overflow-hidden bg-night text-white">
            <Img src={media.people.professional} alt="" className="absolute inset-0 size-full opacity-70" />
            <div className="absolute inset-0 bg-gradient-to-t from-night via-night/40 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-7 sm:p-9">
              <p className="eyebrow text-glow">Partnerships desk</p>
              <p className="mt-2 font-display text-3xl font-bold leading-tight">A real person calls you back — within one working day.</p>
              <p className="mt-3 text-sm text-white/70">{s.support_phone} · {s.support_email}</p>
            </div>
          </div>
          <div className="p-6 sm:p-10">
            <h2 className="font-display text-3xl font-bold tracking-tight">Let&apos;s talk.</h2>
            <p className="mb-6 mt-1 text-[15px] text-muted">Tell us what you have in mind — we&apos;ll come prepared.</p>
            <PartnerForm key={interest ?? "none"} interest={interest} />
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="wrap">
        <SectionHeading eyebrow="Before you ask" title="Partner" accent="questions" />
        <div className="grid gap-3 lg:grid-cols-2">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group rounded-2xl border border-line bg-white p-5 transition open:shadow-card">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                {q}
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-mist text-lg transition group-open:rotate-45 group-open:bg-brand group-open:text-white">+</span>
              </summary>
              <p className="mt-3 text-[15px] leading-relaxed text-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
