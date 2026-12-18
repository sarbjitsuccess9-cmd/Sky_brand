import type { Metadata } from "next";
import { buildMetadata } from "@/features/seo/metadata";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BadgeCheck, CalendarClock, CheckCircle2, Gift, Languages, Lock, MapPin, MessageSquareText, Star, Timer } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { Reveal } from "@/components/motion/Reveal";
import { formatINR } from "@/lib/format";
import { getSession } from "@/lib/session";
import { freeSessionStatus, freeWindowDays, getExpert, listExperts, platformsForSignedIn } from "@/features/experts/queries";
import { EXPERT_TYPES, PLATFORMS, platformLabel } from "@/features/experts/types";
import { BookingForm } from "@/features/experts/components/BookingForm";
import { ExpertCard } from "@/features/experts/components/ExpertCard";
import { PlatformIcon } from "@/features/experts/components/PlatformIcon";
import { TypeIcon } from "@/features/experts/components/TypeIcon";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const e = await getExpert((await params).slug);
  return e ? buildMetadata({ title: `${e.name}: ${e.title}`, description: e.bio || `${e.name}, ${e.title}. Book a session on Sky Brand.`, path: `/experts/${e.slug}`, kicker: "Expert" }) : { title: "Expert not found", robots: { index: false } };
}

export default async function ExpertPage({ params }: { params: Params }) {
  const { slug } = await params;
  const [e, session] = await Promise.all([getExpert(slug), getSession()]);
  if (!e) notFound();
  const member = !!session && session.role !== "admin";
  const [platformMap, free, windowDays, related] = await Promise.all([
    platformsForSignedIn([e.id]),
    member && session ? freeSessionStatus(session) : Promise.resolve(null),
    freeWindowDays(),
    listExperts({ type: e.type, limit: 5 }),
  ]);
  const platforms = session ? (platformMap.get(e.id) ?? []) : null;
  const relatedPlatforms = session ? await platformsForSignedIn(related.map((r) => r.id)) : null;
  const type = EXPERT_TYPES.find((t) => t.key === e.type);
  const first = e.name.replace(/^(CA|Adv\.)\s+/, "").split(" ")[0];
  const here = `/experts/${e.slug}`;

  return (
    <div className="space-y-12 pb-24 pt-4 lg:pt-6">
      <div className="wrap">
        <Link href="/experts" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink">
          <ArrowLeft className="size-4" /> All experts
        </Link>
      </div>

      <div className="wrap grid gap-6 lg:grid-cols-[1fr_440px] lg:items-start">
        {/* Profile */}
        <div className="min-w-0 space-y-6">
          <section className="relative isolate overflow-hidden rounded-3xl bg-night text-white">
            <div className="absolute -right-24 -top-24 -z-10 size-96 rounded-full bg-brand/30 blur-[110px]" />
            <div className="grid gap-0 sm:grid-cols-[280px_1fr]">
              <div className="relative aspect-[4/5] overflow-hidden sm:aspect-auto sm:min-h-[360px]">
                <Img src={e.photo ?? undefined} alt={e.name} loading="eager" className="absolute inset-0 size-full animate-pan" />
                <div className="absolute inset-0 bg-gradient-to-t from-night/80 to-transparent sm:bg-gradient-to-r sm:from-transparent sm:to-night/30" />
              </div>
              <div className="flex flex-col justify-end p-6 sm:p-8">
                <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[12px] font-semibold text-glow ring-1 ring-white/15">
                  <TypeIcon type={e.type} className="size-3.5" /> {type?.short}
                </span>
                <h1 className="mt-3 font-display text-[34px] font-extrabold leading-[1] tracking-[-0.03em] sm:text-[44px]">{e.name}</h1>
                <p className="mt-2 text-[15px] text-white/75">{e.title}</p>
                <div className="mt-5 grid grid-cols-3 gap-2">
                  {[
                    [Star, e.rating.toFixed(1), "Rating"],
                    [CheckCircle2, e.sessions_done.toLocaleString("en-IN"), "Sessions"],
                    [BadgeCheck, `${e.years_experience} yrs`, "Experience"],
                  ].map(([Icon, v, l]) => {
                    const I = Icon as typeof Star;
                    return (
                      <div key={l as string} className="rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
                        <I className="size-4 text-glow" />
                        <p className="mt-1.5 font-display text-lg font-bold">{v as string}</p>
                        <p className="text-[11px] text-white/55">{l as string}</p>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-white/65">
                  <span className="inline-flex items-center gap-1.5"><MapPin className="size-3.5" /> {e.city}</span>
                  <span className="inline-flex items-center gap-1.5"><Languages className="size-3.5" /> {e.languages}</span>
                </p>
              </div>
            </div>
          </section>

          {e.bio && (
            <Reveal as="section" className="rounded-3xl border border-line bg-white p-6 sm:p-8">
              <p className="eyebrow text-brand">About {first}</p>
              <p className="mt-3 font-serif text-[24px] italic leading-snug text-ink sm:text-[28px]">“{e.bio}”</p>
            </Reveal>
          )}

          <Reveal as="section" className="rounded-3xl border border-line bg-white p-6 sm:p-8">
            <p className="eyebrow text-brand">What {first} provides</p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight">Bring the problem. Leave with it handled.</h2>
            <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
              {e.provides.map((p, k) => (
                <li key={p} className="flex items-start gap-3 rounded-2xl bg-mist p-3.5 transition hover:bg-brand-50">
                  <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-white font-mono text-[12px] font-bold text-brand shadow-card">{String(k + 1).padStart(2, "0")}</span>
                  <span className="text-[14px] font-medium">{p}</span>
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal as="section" className="grid gap-3 sm:grid-cols-3">
            {[
              [CalendarClock, "Pick a time", "Choose the platform and a slot between 9 AM and 9 PM."],
              [MessageSquareText, "Tell them the problem", "A line or two is enough — they prepare before you meet."],
              [Timer, "Meet & get it done", "Pay after confirmation. Cancel free before it starts."],
            ].map(([Icon, t, b], k) => {
              const I = Icon as typeof Timer;
              return (
                <div key={t as string} className="rounded-2xl border border-line bg-white p-4">
                  <div className="flex items-center gap-2">
                    <span className="grid size-9 place-items-center rounded-xl bg-ink text-white"><I className="size-4" /></span>
                    <span className="font-mono text-[11px] text-faint">STEP {k + 1}</span>
                  </div>
                  <p className="mt-3 text-[15px] font-semibold">{t as string}</p>
                  <p className="text-[13px] text-muted">{b as string}</p>
                </div>
              );
            })}
          </Reveal>
        </div>

        {/* Booking panel */}
        <aside>
          <div className="rounded-3xl border border-line bg-white p-5 shadow-card sm:p-6">
            {platforms ? (
              <>
                <p className="eyebrow text-brand">Book {first}</p>
                <h2 className="mt-1 font-display text-2xl font-bold tracking-tight">Where &amp; when suits you?</h2>
                {member && free && session ? (
                  platforms.length ? (
                    <div className="mt-5">
                      <BookingForm slug={e.slug} expertName={e.name} platforms={platforms} free={free} freeOffered={e.free_first_session} />
                    </div>
                  ) : (
                    <p className="mt-4 text-[14px] text-muted">{first} isn&apos;t taking new bookings right now.</p>
                  )
                ) : (
                  <>
                    <ul className="mt-4 divide-y divide-line">
                      {platforms.map((p) => (
                        <li key={p.platform} className="flex items-center justify-between gap-3 py-2.5 text-[14px]">
                          <span className="inline-flex items-center gap-2"><PlatformIcon platform={p.platform} className="size-4 text-brand" /> {platformLabel(p.platform)}</span>
                          <span className="font-semibold">{formatINR(p.price_per_hour)}/hr</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 rounded-xl bg-mist p-3 text-[12px] text-muted">Staff view — sign in with a member account to book.</p>
                  </>
                )}
              </>
            ) : (
              <div className="text-center">
                <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-ink text-white">
                  <Lock className="size-6" />
                </span>
                <h2 className="mt-4 font-display text-2xl font-bold tracking-tight">Prices &amp; booking are for members</h2>
                <p className="mt-2 text-[14px] text-muted">Log in to see where {first} meets — Zoom, face to face, call or chat — the hourly price, and to book a slot.</p>
                <div className="mt-5 grid grid-cols-4 gap-2" aria-hidden>
                  {PLATFORMS.map((p) => (
                    <div key={p.key} className="rounded-2xl bg-mist p-3">
                      <PlatformIcon platform={p.key} className="mx-auto size-5 text-faint" />
                      <p className="mt-1.5 text-[11px] text-faint">{p.short}</p>
                      <p className="mt-1 h-2.5 rounded-full bg-line" />
                    </div>
                  ))}
                </div>
                <div className="mt-5 grid gap-2">
                  <Link href={`/login?next=${encodeURIComponent(here)}`} className="inline-flex h-12 items-center justify-center rounded-full bg-ink text-sm font-semibold text-white transition hover:bg-night-3">
                    Log in to book
                  </Link>
                  <Link href={`/signup?next=${encodeURIComponent(here)}`} className="inline-flex h-12 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white shadow-glow transition hover:bg-brand-600">
                    Join free
                  </Link>
                </div>
                {e.free_first_session && (
                  <p className="mt-4 flex items-start gap-2 rounded-2xl bg-ok/5 p-3 text-left text-[13px] text-ink ring-1 ring-ok/20">
                    <Gift className="mt-0.5 size-4 shrink-0 text-ok" /> Join today and your first session with {first} is free — for {windowDays} days after you sign up.
                  </p>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {related.filter((r) => r.id !== e.id).length > 0 && (
        <section className="wrap">
          <p className="eyebrow text-brand">More {type?.label.toLowerCase()}</p>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight">Compare before you book</h2>
          <div className="mt-5 grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-4">
            {related
              .filter((r) => r.id !== e.id)
              .slice(0, 4)
              .map((r) => (
                <ExpertCard key={r.id} e={r} platforms={relatedPlatforms ? (relatedPlatforms.get(r.id) ?? []) : null} loginHref={`/login?next=${encodeURIComponent(`/experts/${r.slug}`)}`} freeForMe={!!free?.eligible && r.free_first_session} />
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
