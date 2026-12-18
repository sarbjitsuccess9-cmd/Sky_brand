import type { Metadata } from "next";
import { buildMetadata } from "@/features/seo/metadata";
import { AdSlot } from "@/features/ads/components/AdSlot";
import Link from "next/link";
import { ArrowRight, CalendarCheck, Globe2, MapPin, Mic2, Ticket } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { Reveal } from "@/components/motion/Reveal";
import { getSession } from "@/lib/session";
import { listPast, listUpcoming, memberLocation } from "@/features/webinars/queries";
import { WebinarExplorer } from "@/features/webinars/components/WebinarExplorer";
import { WebinarCard } from "@/features/webinars/components/WebinarCard";

export const metadata: Metadata = buildMetadata({
  title: "Webinars and events for founders: online and in your city",
  description: "Free and paid webinars, workshops, summits and meetups across India's states and cities, and online. See dates in your time zone, register and get reminders.",
  path: "/webinars", kicker: "Webinars",
});
export const dynamic = "force-dynamic";

export default async function WebinarsPage() {
  const session = await getSession();
  const [upcoming, past, member] = await Promise.all([listUpcoming(), listPast(6), memberLocation(session)]);
  const countries = new Set(upcoming.map((w) => w.country_code)).size;
  const cities = new Set(upcoming.map((w) => w.city).filter(Boolean)).size;
  const free = upcoming.filter((w) => Number(w.price) <= 0).length;
  const stats: [string, string][] = [[String(upcoming.length), "upcoming"], [String(cities), "cities"], [String(countries), "countries"], [String(free), "free to join"]];

  return (
    <div className="space-y-12 pb-28 pt-4 lg:space-y-16 lg:pb-16 lg:pt-6">
      <AdSlot slot="webinar_list" className="wrap" />
      <section className="wrap">
        <div className="relative isolate overflow-hidden rounded-3xl bg-night text-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/media/hero/hero-globe.jpg" alt="" className="absolute inset-0 -z-20 size-full object-cover opacity-45" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-night via-night/80 to-night/20" />
          <div className="absolute -right-24 -top-24 -z-10 size-[420px] rounded-full bg-brand/40 blur-[120px]" />
          <div className="p-6 sm:p-10 lg:p-14">
            <Reveal>
              <p className="eyebrow text-glow">Webinars &amp; events</p>
              <h1 className="mt-3 max-w-2xl font-display text-[38px] font-extrabold leading-[0.98] tracking-[-0.04em] sm:text-[56px]">
                Learn it live. <span className="font-serif font-normal italic text-gradient">Meet</span> the people who did it.
              </h1>
              <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-white/75">
                Free and paid sessions in your state and city, online from anywhere and in other countries. Times show in your own time zone, and we remind you before it starts.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <ButtonLink href="#explore" size="lg" arrow>Find an event</ButtonLink>
                <ButtonLink href="/webinars/host" variant="glass" size="lg"><Mic2 className="size-4" /> Host a webinar</ButtonLink>
                {session && session.role !== "admin" && <ButtonLink href="/webinars/my" variant="glass" size="lg"><Ticket className="size-4" /> My tickets</ButtonLink>}
              </div>
              <div className="mt-8 grid max-w-xl grid-cols-4 gap-2.5">
                {stats.map(([n, l]) => (
                  <div key={l} className="rounded-2xl bg-white/10 px-3 py-3 ring-1 ring-white/10 backdrop-blur">
                    <p className="font-display text-2xl font-extrabold leading-none">{n}</p>
                    <p className="mt-1 text-[11px] text-white/65">{l}</p>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      <section id="explore" className="wrap scroll-mt-24">
        <WebinarExplorer webinars={upcoming} nowMs={Date.now()} member={member} />
      </section>

      {past.length > 0 && (
        <section className="wrap">
          <div className="mb-5">
            <p className="eyebrow mb-2 text-brand">Missed one?</p>
            <h2 className="font-display text-[26px] font-bold tracking-[-0.03em] sm:text-3xl">Replays, slides and transcripts</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {past.map((w) => <WebinarCard key={w.id} w={w} />)}
          </div>
        </section>
      )}

      <section className="wrap">
        <div className="grid items-center gap-6 rounded-3xl bg-brand-50 p-6 sm:p-10 lg:grid-cols-[1.3fr_1fr]">
          <div>
            <p className="eyebrow text-brand">For experts, entrepreneurs and partners</p>
            <h2 className="mt-2 font-display text-[28px] font-bold leading-tight tracking-[-0.03em] sm:text-4xl">Have something to teach? Fill a room, or a Zoom.</h2>
            <p className="mt-3 max-w-xl text-[15px] text-muted">Propose a webinar in a few minutes. Our team reviews it, lists it here for members across states and countries, handles registration and reminders, and shares your replay.</p>
          </div>
          <div className="flex flex-wrap gap-3 lg:justify-end">
            <ButtonLink href="/webinars/host" arrow>Host a webinar</ButtonLink>
            <Link href="/support#call" className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-white px-5 text-sm font-semibold hover:border-ink">Want one in your city? <ArrowRight className="size-4" /></Link>
          </div>
        </div>
        <ul className="mt-6 grid gap-3 text-[13px] text-muted sm:grid-cols-3">
          <li className="flex items-center gap-2"><MapPin className="size-4 text-brand" /> In-person events across India's states</li>
          <li className="flex items-center gap-2"><Globe2 className="size-4 text-brand" /> Dubai, Singapore, London, New York and more</li>
          <li className="flex items-center gap-2"><CalendarCheck className="size-4 text-brand" /> Calendar invites and 24h + 1h reminders</li>
        </ul>
      </section>
    </div>
  );
}
