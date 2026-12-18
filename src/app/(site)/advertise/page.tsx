import type { Metadata } from "next";
import { buildMetadata } from "@/features/seo/metadata";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Eye, MousePointerClick, ShieldCheck, Wallet } from "lucide-react";
import { flag } from "@/features/admin/flags";
import { listSlots } from "@/features/ads/queries";
import { getAdSettings } from "@/features/ads/settings";
import { fmtRate } from "@/features/ads/types";
import { AdvertiseForm } from "@/features/ads/components/AdvertiseForm";

export const metadata: Metadata = buildMetadata({
  title: "Advertise your business on Sky Brand",
  description: "Put your business in front of Sky Brand shoppers and entrepreneurs. Pay only for views or clicks from a pre-paid wallet, and see the rate card before you start.",
  path: "/advertise", kicker: "Advertise",
});
export const revalidate = 300;

const STEPS = [
  { icon: Wallet, title: "Add money to your ad wallet", body: "From ₹500. Unused balance can be refunded." },
  { icon: BadgeCheck, title: "Create your ad", body: "A picture, a line of text and a link. Our team checks it within a working day." },
  { icon: Eye, title: "Show up where people look", body: "Home page, categories, search, blog, store directory and more — always marked “Sponsored”." },
  { icon: MousePointerClick, title: "Watch it work", body: "Views, clicks and spend by day. Pause any time." },
];

export default async function AdvertisePage() {
  const [slots, s, on] = await Promise.all([listSlots(true), getAdSettings(), flag("advertising", true)]);
  return (
    <div className="space-y-14 pb-16 pt-4 lg:pt-6">
      <section className="wrap">
        <div className="relative overflow-hidden rounded-3xl bg-night p-7 text-white sm:p-12">
          <div className="absolute -left-24 -top-24 size-80 rounded-full bg-brand/40 blur-[110px]" />
          <div className="relative max-w-2xl">
            <p className="eyebrow text-glow">Advertise with us</p>
            <h1 className="mt-3 font-display text-[38px] font-extrabold leading-[1.02] tracking-[-0.04em] sm:text-[54px]">Be the brand people see <span className="font-serif font-normal italic text-gradient">first.</span></h1>
            <p className="mt-4 text-[16px] leading-relaxed text-white/75">Sky Brand brings together shoppers, founders and sellers across India. Reach them with simple, honest ads — you only pay for the views or clicks you get.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/engine/ads?tab=new" className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-6 text-[14px] font-bold text-white hover:bg-brand-600">I have a Sky Brand business <ArrowRight className="size-4" aria-hidden /></Link>
              <Link href="/seller/ads/sky?tab=new" className="inline-flex h-11 items-center rounded-full border border-white/25 px-6 text-[14px] font-bold text-white hover:bg-white/10">I’m a seller</Link>
              <a href="#talk" className="inline-flex h-11 items-center rounded-full border border-white/25 px-6 text-[14px] font-bold text-white hover:bg-white/10">Not on Sky Brand yet</a>
            </div>
            {!on && <p className="mt-4 rounded-xl bg-white/10 p-3 text-[13px]">Ads are paused for a short while. Leave your details below and we’ll write to you when they’re back.</p>}
          </div>
        </div>
      </section>

      <section className="wrap">
        <p className="eyebrow">How it works</p>
        <h2 className="mt-2 font-display text-[28px] font-extrabold tracking-tight sm:text-[34px]">Four steps. No agency needed.</h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((x, i) => (
            <li key={x.title} className="rounded-2xl border border-line bg-white p-5">
              <span className="flex size-10 items-center justify-center rounded-xl bg-brand/10 text-brand"><x.icon className="size-5" aria-hidden /></span>
              <p className="mt-3 text-[11px] font-bold uppercase tracking-widest text-muted">Step {i + 1}</p>
              <p className="mt-1 text-[16px] font-extrabold tracking-tight">{x.title}</p>
              <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{x.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="wrap" id="rates">
        <p className="eyebrow">Rate card</p>
        <h2 className="mt-2 font-display text-[28px] font-extrabold tracking-tight sm:text-[34px]">Where your ad can appear</h2>
        <p className="mt-2 max-w-2xl text-[14.5px] text-muted">Prices are a starting rate before GST ({s.gst_percent}%). Your campaign page shows an estimate of views before you pay anything.</p>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {slots.map((x) => (
            <article key={x.slot_key} className="flex flex-col rounded-2xl border border-line bg-white p-5">
              <p className="text-[11px] font-bold uppercase tracking-widest text-muted">{x.location}</p>
              <h3 className="mt-1 text-[17px] font-extrabold tracking-tight">{x.label}</h3>
              <p className="mt-1 flex-1 text-[13.5px] leading-relaxed text-muted">{x.description}</p>
              <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-3 text-[12.5px]">
                <div><dt className="text-muted">From</dt><dd className="font-extrabold text-ink">{fmtRate(x.price_model, x.price)}</dd></div>
                <div><dt className="text-muted">Size</dt><dd className="font-bold">{x.width}×{x.height}px</dd></div>
                <div className="col-span-2"><dt className="text-muted">Formats</dt><dd className="font-bold capitalize">{x.formats.split(",").join(", ")}</dd></div>
              </dl>
            </article>
          ))}
        </div>
      </section>

      <section className="wrap">
        <div className="flex gap-3 rounded-2xl border border-line bg-mist p-5">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden />
          <p className="text-[13.5px] leading-relaxed text-muted"><b className="text-ink">Our promise.</b> Every ad is reviewed by a person and marked “Sponsored”. We filter bots and repeat clicks so you only pay for real attention. Ads can’t carry phone numbers or e-mail addresses — buyers reach you through Sky Brand’s recorded chat, which keeps everyone safe.</p>
        </div>
      </section>

      <section className="wrap" id="talk">
        <div className="mx-auto max-w-3xl rounded-3xl border border-line bg-white p-6 sm:p-9">
          <p className="eyebrow">Not on Sky Brand yet?</p>
          <h2 className="mt-2 font-display text-[26px] font-extrabold tracking-tight">Tell us what you’d like to advertise</h2>
          <p className="mb-6 mt-1 text-[14px] text-muted">We’ll set up your advertiser account and walk you through your first campaign.</p>
          <AdvertiseForm />
        </div>
      </section>
    </div>
  );
}
