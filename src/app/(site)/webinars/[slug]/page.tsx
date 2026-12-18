import type { Metadata } from "next";
import { buildMetadata } from "@/features/seo/metadata";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarPlus, ChevronDown, Clock, Download, ExternalLink, FileText, Globe2, MapPin, Presentation, Star, Video } from "lucide-react";
import { Avatar, Badge, Img } from "@/components/ui/Bits";
import { env } from "@/lib/env";
import { getSession } from "@/lib/session";
import { googleCalendarUrl, whereText } from "@/features/webinars/ics";
import { findRegistration, getWebinar, relatedWebinars } from "@/features/webinars/queries";
import { COUNTRY_FLAG, hasEnded, isFull, isLive, kindLabel, modeLabel, placeLine, seatsLeft, topicLabel, utc } from "@/features/webinars/types";
import { LocalTime } from "@/features/webinars/components/LocalTime";
import { RegisterBox, type BoxMember, type BoxReg } from "@/features/webinars/components/RegisterBox";
import { FeedbackForm, ShareButtons, TimezoneConverter } from "@/features/webinars/components/DetailBits";
import { WebinarCard } from "@/features/webinars/components/WebinarCard";
import { one } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const w = await getWebinar((await params).slug);
  if (!w) return { title: "Webinar not found" };
  const title = `${w.title}${w.city ? ` · ${w.city}` : ""}`;
  return buildMetadata({ title, description: w.summary ?? w.subtitle ?? `${w.title}: a webinar on Sky Brand.`, path: `/webinars/${w.slug}`, image: w.cover || undefined, kicker: "Webinar" });
}

function ReplayPlayer({ url, title }: { url: string; title: string }) {
  const yt = /(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})/.exec(url);
  if (yt) return <iframe className="aspect-video w-full rounded-2xl" src={`https://www.youtube-nocookie.com/embed/${yt[1]}`} title={title} allowFullScreen loading="lazy" />;
  if (/\.(mp4|webm)(\?|$)/i.test(url)) return <video className="aspect-video w-full rounded-2xl bg-ink" src={url} controls playsInline preload="metadata" />;
  return <a href={url} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-6 text-sm font-semibold text-white"><Video className="size-4" /> Watch the replay</a>;
}

export default async function WebinarPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ t?: string }> }) {
  const [{ slug }, { t }, session] = await Promise.all([params, searchParams, getSession()]);
  const w = await getWebinar(slug);
  if (!w) notFound();
  const [reg, related] = await Promise.all([findRegistration(w.id, session, t), relatedWebinars(w)]);
  const ended = hasEnded(w);
  const live = isLive(w);
  const cancelled = w.status === "cancelled";
  const left = seatsLeft(w);
  const url = `${env.appUrl}/webinars/${w.slug}`;
  const startsSoon = utc(w.starts_at).getTime() - Date.now() < 30 * 60_000 && !ended;

  let member: BoxMember = null;
  if (session && session.role !== "admin") {
    let phone = "";
    if (session.role === "entrepreneur") phone = (await one<{ mobile: string }>("SELECT mobile FROM eb_vendor_list WHERE id = ?", [session.uid]))?.mobile ?? "";
    else if (session.role === "customer") phone = (await one<{ contact: string }>("SELECT contact FROM client_list WHERE id = ?", [session.uid]))?.contact ?? "";
    member = { name: session.name, email: session.email, phone, loggedIn: true };
  }
  const boxReg: BoxReg | null = reg && reg.status !== "cancelled" ? { id: reg.id, token: reg.token, status: reg.status as "registered" | "waitlist", pay_status: reg.pay_status, guests: reg.guests, amount: Number(reg.amount), attended: !!reg.attended, certificate_no: reg.certificate_no, name: reg.name } : null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: w.title,
    description: w.summary ?? undefined,
    startDate: utc(w.starts_at).toISOString(),
    endDate: utc(w.ends_at).toISOString(),
    eventStatus: cancelled ? "https://schema.org/EventCancelled" : "https://schema.org/EventScheduled",
    eventAttendanceMode: w.mode === "online" ? "https://schema.org/OnlineEventAttendanceMode" : w.mode === "offline" ? "https://schema.org/OfflineEventAttendanceMode" : "https://schema.org/MixedEventAttendanceMode",
    location: w.mode === "online" ? { "@type": "VirtualLocation", url } : { "@type": "Place", name: w.venue ?? w.city, address: { "@type": "PostalAddress", streetAddress: w.address ?? undefined, addressLocality: w.city ?? undefined, addressRegion: w.state ?? undefined, addressCountry: w.country_code } },
    image: w.cover ? [`${env.appUrl}${w.cover}`] : undefined,
    organizer: { "@type": "Organization", name: "Sky Brand", url: env.appUrl },
    performer: { "@type": "Person", name: w.host_name },
    offers: { "@type": "Offer", price: Number(w.price), priceCurrency: "INR", availability: isFull(w) ? "https://schema.org/SoldOut" : "https://schema.org/InStock", url },
    ...(w.rating_count > 0 ? { aggregateRating: { "@type": "AggregateRating", ratingValue: w.rating_avg, reviewCount: w.rating_count } } : {}),
  };

  const box = { id: w.id, slug: w.slug, title: w.title, price: Number(w.price), mode: w.mode, full: isFull(w), waitlist: !!w.waitlist_enabled, ended: ended || cancelled, live, startsSoon, hasJoin: !!w.join_url, certificate: !!w.certificate, seatsLeft: left, googleUrl: googleCalendarUrl(w, url) };
  const h2 = "font-display text-[22px] font-bold tracking-[-0.02em] sm:text-2xl";

  return (
    <div className="pb-48 lg:pb-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <section className="relative isolate overflow-hidden bg-night text-white">
        <Img src={w.cover ?? "/media/banners/banner-education.jpg"} alt="" className="absolute inset-0 -z-20 size-full object-cover opacity-40" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-night via-night/70 to-night/40" />
        <div className="wrap py-8 sm:py-12 lg:py-16">
          <nav className="mb-4 text-[12px] text-white/60"><Link href="/webinars" className="hover:text-white">Webinars</Link> / {topicLabel(w.topic)}</nav>
          <div className="flex flex-wrap gap-2">
            <Badge tone="glass" className="text-white">{kindLabel(w.kind)}</Badge>
            <Badge tone="glass" className="text-white">{modeLabel(w.mode)}</Badge>
            <Badge tone="glass" className="text-white">{w.language}</Badge>
            {live && <Badge tone="sale">LIVE now</Badge>}
            {cancelled && <Badge tone="sale">Cancelled</Badge>}
            {ended && !cancelled && <Badge tone="muted">Finished</Badge>}
          </div>
          <h1 className="mt-4 max-w-3xl font-display text-[32px] font-extrabold leading-[1.02] tracking-[-0.035em] sm:text-5xl">{w.title}</h1>
          {w.subtitle && <p className="mt-3 max-w-2xl text-[16px] text-white/75">{w.subtitle}</p>}
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:max-w-3xl">
            <div className="flex gap-3 text-[14px]">
              <Clock className="mt-0.5 size-5 shrink-0 text-glow" />
              <LocalTime startsAt={w.starts_at} endsAt={w.ends_at} tz={w.timezone} block className="text-white/90 [&_.text-muted]:text-white/60 [&_.text-brand]:text-glow" />
            </div>
            <div className="flex gap-3 text-[14px]">
              {w.mode === "online" ? <Globe2 className="mt-0.5 size-5 shrink-0 text-glow" /> : <MapPin className="mt-0.5 size-5 shrink-0 text-glow" />}
              <div>
                <p className="font-semibold">{COUNTRY_FLAG[w.country_code] ?? ""} {placeLine(w)}</p>
                {w.venue && <p className="text-white/70">{w.venue}</p>}
              </div>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3 text-[14px]">
            <Avatar name={w.host_name} src={w.host_photo} size={40} />
            <div><p className="font-semibold">{w.host_name}</p>{w.host_title && <p className="text-[12px] text-white/65">{w.host_title}</p>}</div>
            {w.rating_count > 0 && <p className="ml-2 inline-flex items-center gap-1 text-[13px]"><Star className="size-4 fill-gold text-gold" /> {w.rating_avg} <span className="text-white/60">({w.rating_count})</span></p>}
          </div>
        </div>
      </section>

      <div className="wrap mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-12">
        <div className="min-w-0 space-y-10">
          {cancelled && <p className="rounded-2xl bg-sale/10 p-4 text-[14px] text-sale">This event was cancelled. {w.review_note}</p>}

          {ended && !cancelled && (w.replay_url || w.slides_url || w.transcript) && (
            <section className="space-y-4">
              <h2 className={h2}>Replay, slides and transcript</h2>
              {w.replay_url && <ReplayPlayer url={w.replay_url} title={w.title} />}
              {w.slides_url && <a href={w.slides_url} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full border border-line px-5 text-sm font-semibold hover:border-ink"><Presentation className="size-4" /> Download slides <ExternalLink className="size-3.5" /></a>}
              {w.transcript && (
                <details className="group rounded-2xl border border-line bg-white p-4" open>
                  <summary className="flex cursor-pointer list-none items-center justify-between font-semibold"><span className="inline-flex items-center gap-2"><FileText className="size-4 text-brand" /> Transcript</span><ChevronDown className="size-4 transition group-open:rotate-180" /></summary>
                  <div className="mt-3 max-h-96 space-y-3 overflow-y-auto text-[14px] leading-relaxed text-ink/80">{w.transcript.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>
                </details>
              )}
            </section>
          )}

          {boxReg && boxReg.status === "registered" && (ended || live) && reg && (
            <section><FeedbackForm token={reg.token} rating={reg.rating} feedback={reg.feedback} /></section>
          )}

          <section className="space-y-3">
            <h2 className={h2}>About this {kindLabel(w.kind).toLowerCase()}</h2>
            {(w.description ?? w.summary ?? "").split(/\n{2,}/).map((p, i) => <p key={i} className="text-[15px] leading-relaxed text-ink/80">{p}</p>)}
            {w.audience && <p className="text-[14px] text-muted"><strong className="text-ink">Who it's for:</strong> {w.audience}</p>}
          </section>

          {w.outcomes.length > 0 && (
            <section className="space-y-3">
              <h2 className={h2}>What you'll learn</h2>
              <ul className="grid gap-2.5 sm:grid-cols-2">
                {w.outcomes.map((o) => <li key={o} className="flex gap-2.5 rounded-xl bg-brand-50 p-3.5 text-[14px]"><span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-brand text-[11px] text-white">✓</span>{o}</li>)}
              </ul>
            </section>
          )}

          {w.agenda.length > 0 && (
            <section className="space-y-3">
              <h2 className={h2}>Agenda</h2>
              <ol className="relative space-y-4 border-l-2 border-brand/20 pl-5">
                {w.agenda.map((a, i) => (
                  <li key={i} className="relative">
                    <span className="absolute -left-[27px] top-1.5 size-3 rounded-full bg-brand ring-4 ring-white" />
                    {a.time && <p className="font-mono text-[12px] font-semibold text-brand">{a.time}</p>}
                    <p className="font-semibold">{a.title}</p>
                    {a.detail && <p className="text-[14px] text-muted">{a.detail}</p>}
                  </li>
                ))}
              </ol>
            </section>
          )}

          <section className="space-y-3">
            <h2 className={h2}>{w.speakers.length > 1 ? "Speakers" : "Your host"}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {(w.speakers.length ? w.speakers : [{ name: w.host_name, title: w.host_title ?? undefined, photo: w.host_photo ?? undefined }]).map((s) => (
                <div key={s.name} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3.5">
                  <Avatar name={s.name} src={s.photo} size={52} />
                  <div><p className="font-semibold">{s.name}</p>{s.title && <p className="text-[13px] text-muted">{s.title}</p>}</div>
                </div>
              ))}
            </div>
          </section>

          {w.mode !== "online" && (
            <section className="space-y-3">
              <h2 className={h2}>Venue</h2>
              <div className="rounded-2xl border border-line bg-white p-4 text-[14px]">
                <p className="font-semibold">{w.venue}</p>
                <p className="mt-0.5 text-muted">{whereText(w)}</p>
                {w.map_url && <a href={w.map_url} target="_blank" rel="noreferrer" className="mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-brand px-5 text-[13px] font-semibold text-white"><MapPin className="size-4" /> Open in Maps</a>}
              </div>
            </section>
          )}

          <section className="space-y-3">
            <h2 className={h2}>Time in your zone</h2>
            <TimezoneConverter startsAt={w.starts_at} endsAt={w.ends_at} eventTz={w.timezone} />
          </section>

          {!ended && (
            <section className="space-y-3">
              <h2 className={h2}>Add to calendar and share</h2>
              <div className="flex flex-wrap gap-2">
                <a href={`/webinars/${w.slug}/ics`} download className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-[13px] font-semibold hover:border-ink"><Download className="size-4" /> Calendar file (.ics)</a>
                <a href={box.googleUrl} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-[13px] font-semibold hover:border-ink"><CalendarPlus className="size-4" /> Google Calendar</a>
              </div>
              <ShareButtons title={w.title} path={`/webinars/${w.slug}`} />
            </section>
          )}

          {w.faq.length > 0 && (
            <section className="space-y-3">
              <h2 className={h2}>Questions</h2>
              <div className="divide-y divide-line rounded-2xl border border-line bg-white">
                {w.faq.map((f) => (
                  <details key={f.q} className="group p-4">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[15px] font-semibold">{f.q}<ChevronDown className="size-4 shrink-0 transition group-open:rotate-180" /></summary>
                    <p className="mt-2 text-[14px] leading-relaxed text-muted">{f.a}</p>
                  </details>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="lg:sticky lg:top-40 lg:self-start">
          <RegisterBox w={box} member={member} reg={boxReg} />
        </aside>
      </div>

      {related.length > 0 && (
        <section className="wrap mt-14">
          <h2 className={`${h2} mb-5`}>More events you may like</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{related.map((r) => <WebinarCard key={r.id} w={r} />)}</div>
        </section>
      )}
    </div>
  );
}
