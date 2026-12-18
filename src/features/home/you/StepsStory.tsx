"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, BadgeCheck, CheckCircle2, Clock, ShoppingBag } from "lucide-react";
import { media } from "@/lib/media";
import { cn } from "@/lib/utils";

const STEPS = [
  {
    n: "01",
    title: "Your Idea",
    body: "Say it in your own words — or pick from 112 proven business types. The wizard never starts with a blank page.",
    chips: ["I have a new idea", "112 business types", "Save & resume"],
    img: media.wizard.idea,
  },
  {
    n: "02",
    title: "Your Domain",
    body: "Brand name, logo and your own web address, reserved in minutes. No logo yet? Don't worry — we've got it.",
    chips: ["Brand name", "Free logo", "yourbrand.skybrand.in"],
    img: media.wizard.brand,
  },
  {
    n: "03",
    title: "Your Documentation",
    body: "GST, Udyam, trademark, IEC — upload what you have. Our team files the rest with you, and you see every status live.",
    chips: ["GST", "Udyam", "Trademark", "IEC"],
    img: media.wizard.docs,
  },
  {
    n: "04",
    title: "Your Market",
    body: "Choose how you sell, list your first product and price it. Your storefront designs itself around your sample photo.",
    chips: ["E-commerce", "B2B", "Retail", "Services"],
    img: media.wizard.market,
  },
  {
    n: "05",
    title: "Straight to Orders",
    body: "Payments, delivery and marketplaces connected. Then the first ping arrives — and it's yours.",
    chips: ["UPI & cards", "48-city delivery", "Amazon · Flipkart"],
    img: media.wizard.orders,
  },
];

function Overlay({ k }: { k: number }) {
  const card = "glass absolute bottom-5 left-5 right-5 rounded-2xl p-4 text-white shadow-lift sm:right-auto sm:w-[340px]";
  if (k === 0)
    return (
      <div className={card}>
        <p className="font-mono text-[10px] uppercase tracking-wider text-white/60">Name your idea</p>
        <p className="mt-1.5 rounded-xl bg-white/90 px-3 py-2.5 text-[14px] font-medium text-ink">Hand-made lamps for calm homes<span className="animate-pulse">|</span></p>
        <p className="mt-2 text-[12px] text-white/70">Matched: Furniture Showroom · Art &amp; Handicrafts</p>
      </div>
    );
  if (k === 1)
    return (
      <div className={card}>
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-[#1b1712] font-serif text-2xl italic text-[#e8c48a]">H</span>
          <div>
            <p className="font-display text-lg font-bold">Halo Decor</p>
            <p className="flex items-center gap-1 text-[12px] text-ok"><BadgeCheck className="size-3.5" /> halo-decor.skybrand.in is available</p>
          </div>
        </div>
      </div>
    );
  if (k === 2)
    return (
      <div className={card}>
        {[
          ["GST registration", "Approved", "text-ok"],
          ["Udyam (MSME)", "Completed", "text-ok"],
          ["Trademark · class 11", "Filing", "text-gold"],
        ].map(([a, b, c]) => (
          <p key={a} className="flex items-center justify-between border-b border-white/10 py-1.5 text-[13px] last:border-0">
            {a} <span className={cn("flex items-center gap-1 font-semibold", c)}>{b === "Filing" ? <Clock className="size-3.5" /> : <CheckCircle2 className="size-3.5" />} {b}</span>
          </p>
        ))}
      </div>
    );
  if (k === 3)
    return (
      <div className={cn(card, "flex items-center gap-3")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={media.product.deskLamp} alt="" className="size-14 rounded-xl object-cover" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">Halo Walnut Desk Lamp</p>
          <p className="text-[13px] text-white/70">₹3,490 · 85 in stock</p>
        </div>
        <span className="rounded-full bg-ok px-2.5 py-1 text-[11px] font-bold text-white">Live</span>
      </div>
    );
  return (
    <div className={cn(card, "flex items-center gap-3")}>
      <span className="grid size-11 animate-pulse-ring place-items-center rounded-full bg-brand"><ShoppingBag className="size-5" /></span>
      <div>
        <p className="font-semibold">New order · ₹3,490</p>
        <p className="text-[13px] text-white/70">Rhea from Pune · just now</p>
      </div>
    </div>
  );
}

/** The five steps as a sticky scroll story (image + live UI on the left, steps on the right). */
export function StepsStory() {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(Number((e.target as HTMLElement).dataset.k))),
      { rootMargin: "-45% 0px -45% 0px" },
    );
    refs.current.forEach((r) => r && io.observe(r));
    return () => io.disconnect();
  }, []);

  return (
    <div className="grid gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
      <div className="hidden lg:block">
        <div className="sticky top-32 h-[560px] overflow-hidden rounded-3xl bg-night">
          <AnimatePresence initial={false}>
            <motion.div key={active} className="absolute inset-0" initial={{ opacity: 0, scale: 1.06 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.7 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={STEPS[active]!.img} alt="" className="size-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-night/80 via-transparent to-night/30" />
              <Overlay k={active} />
            </motion.div>
          </AnimatePresence>
          <div className="absolute left-5 top-5 flex gap-1.5">
            {STEPS.map((s, k) => (
              <span key={s.n} className={cn("h-1.5 rounded-full transition-all duration-500", k === active ? "w-10 bg-glow" : "w-4 bg-white/40")} />
            ))}
          </div>
          <p className="absolute right-6 top-3 font-display text-7xl font-extrabold text-white/20">{STEPS[active]!.n}</p>
        </div>
      </div>

      <div>
        {STEPS.map((s, k) => (
          <div
            key={s.n}
            data-k={k}
            ref={(el) => {
              refs.current[k] = el;
            }}
            className={cn("flex flex-col justify-center border-l-2 py-8 pl-6 transition-all duration-500 sm:pl-10 lg:min-h-[340px]", k === active ? "border-brand opacity-100" : "border-line opacity-100 lg:opacity-45")}
          >
            <div className="relative mb-5 aspect-[16/10] overflow-hidden rounded-2xl lg:hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.img} alt="" loading="lazy" className="size-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-night/70 to-transparent" />
              <Overlay k={k} />
            </div>
            <p className="font-display text-6xl font-extrabold leading-none tracking-tighter text-transparent [-webkit-text-stroke:1.5px_var(--color-brand)] sm:text-7xl">{s.n}</p>
            <h3 className="mt-3 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">{s.title}</h3>
            <p className="mt-3 max-w-md text-[16px] leading-relaxed text-muted">{s.body}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {s.chips.map((c) => (
                <span key={c} className="rounded-full bg-brand-50 px-3 py-1 text-[12px] font-semibold text-brand-700 ring-1 ring-brand/15">{c}</span>
              ))}
            </div>
            {k === STEPS.length - 1 && (
              <Link href="/start" className="group mt-7 inline-flex h-12 w-fit items-center gap-2 rounded-full bg-ink px-6 text-sm font-semibold text-white transition hover:bg-brand">
                Begin step one <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
              </Link>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
