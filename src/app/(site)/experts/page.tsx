import type { Metadata } from "next";
import { buildMetadata } from "@/features/seo/metadata";
import Link from "next/link";
import { CalendarClock, Gift, Lock, Search, Star, UsersRound } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { Reveal } from "@/components/motion/Reveal";
import { cn } from "@/lib/utils";
import { getSession } from "@/lib/session";
import { countExpertsByType, freeSessionStatus, freeWindowDays, isExpertType, isPlatform, listExperts, platformsForSignedIn } from "@/features/experts/queries";
import { EXPERT_TYPES, PLATFORMS } from "@/features/experts/types";
import { ExpertCard } from "@/features/experts/components/ExpertCard";
import { ExpertToggles } from "@/features/experts/components/ExpertFilters";
import { PlatformIcon } from "@/features/experts/components/PlatformIcon";
import { TypeIcon } from "@/features/experts/components/TypeIcon";

export const metadata: Metadata = buildMetadata({
  title: "Book business experts: coaches, CAs, lawyers and guides",
  description: "Book a business coach, documentation guide, CA, lawyer or growth expert on video, face to face, by call or chat. Your first session is free when you are new.",
  path: "/experts", kicker: "Experts",
});

type SP = Promise<{ type?: string; platform?: string; online?: string; free?: string; q?: string }>;

const PLATFORM_COPY: Record<string, string> = {
  zoom: "Screen-share your forms and numbers",
  in_person: "Sit across the table in their office",
  call: "Quick answers, no camera needed",
  chat: "Text at your pace, keep the thread",
};

export default async function ExpertsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const session = await getSession();
  const signedIn = !!session && session.role !== "admin";
  const type = isExpertType(sp.type) ? sp.type : undefined;
  // Platform filters reveal where experts meet people — members only.
  const platform = signedIn && isPlatform(sp.platform) ? sp.platform : undefined;
  const q = (sp.q ?? "").trim().slice(0, 60) || undefined;

  const [experts, counts, windowDays, free] = await Promise.all([
    listExperts({ type, platform, online: signedIn && sp.online === "1", freeOnly: sp.free === "1", q }),
    countExpertsByType(),
    freeWindowDays(),
    session && signedIn ? freeSessionStatus(session) : Promise.resolve(null),
  ]);
  const platforms = signedIn ? await platformsForSignedIn(experts.map((e) => e.id)) : null;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const hrefWith = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { type, platform, online: sp.online, free: sp.free, q, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return `/experts${s ? `?${s}` : ""}`;
  };
  const loginHref = `/login?next=${encodeURIComponent(hrefWith({}))}`;
  const mosaic = experts.length >= 6 ? experts.slice(0, 6) : (await listExperts({ limit: 6 }));

  return (
    <div className="space-y-10 pb-16 pt-4 lg:pt-6">
      {/* Hero */}
      <section className="wrap">
        <div className="relative isolate grid overflow-hidden rounded-3xl bg-night text-white lg:grid-cols-[1.15fr_1fr]">
          <div className="absolute -left-24 -top-24 -z-10 size-96 rounded-full bg-brand/30 blur-[110px]" />
          <div className="absolute -bottom-32 right-10 -z-10 size-96 rounded-full bg-glow/15 blur-[120px]" />
          <div className="p-7 sm:p-10 lg:p-12">
            <p className="eyebrow text-glow">Experts on call</p>
            <h1 className="mt-3 font-display text-[40px] font-extrabold leading-[0.98] tracking-[-0.04em] sm:text-[56px]">
              Real people. Real answers. <span className="font-serif font-normal italic text-gradient">Today.</span>
            </h1>
            <p className="mt-4 max-w-lg text-[15px] text-white/70">
              Business coaches, documentation guides, CAs, lawyers, marketers and tech experts — on Zoom, face to face, a quick call or a chat.
            </p>

            {free?.eligible ? (
              <div className="mt-6 inline-flex items-center gap-3 rounded-2xl bg-ok/15 px-4 py-3 ring-1 ring-ok/30">
                <Gift className="size-5 text-ok" />
                <p className="text-[14px]">
                  <span className="font-semibold">Your first session is free</span>{" "}
                  <span className="text-white/65">— {free.daysLeft > 0 ? `${free.daysLeft} day${free.daysLeft === 1 ? "" : "s"} left` : "last day today"}</span>
                </p>
              </div>
            ) : !session ? (
              <div className="mt-6 inline-flex items-center gap-3 rounded-2xl bg-white/5 px-4 py-3 ring-1 ring-white/10">
                <Gift className="size-5 text-glow" />
                <p className="text-[14px] text-white/80">
                  New here? Your first session is <span className="font-semibold text-white">free</span> for {windowDays} days after you join.
                </p>
              </div>
            ) : null}

            <div className="mt-7 grid max-w-lg grid-cols-3 gap-3">
              {[
                [UsersRound, `${total}`, "Experts"],
                [Star, "4.8★", "Average rating"],
                [CalendarClock, "9–9", "Every day, IST"],
              ].map(([Icon, v, l]) => {
                const I = Icon as typeof Star;
                return (
                  <div key={l as string} className="rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
                    <I className="size-5 text-glow" />
                    <p className="mt-2 font-display text-xl font-bold">{v as string}</p>
                    <p className="text-[11px] text-white/55">{l as string}</p>
                  </div>
                );
              })}
            </div>
            <div className="mt-7 flex flex-wrap gap-3">
              {session ? (
                <>
                  <Link href="/experts/bookings" className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-ink transition hover:bg-glow">
                    <CalendarClock className="size-4" /> My sessions
                  </Link>
                  {session.role !== "admin" && (
                    <Link href="/experts/apply" className="inline-flex h-12 items-center gap-2 rounded-full border border-white/20 px-5 text-sm font-semibold transition hover:bg-white/10">
                      List your consultancy
                    </Link>
                  )}
                </>
              ) : (
                <>
                  <Link href={`/signup?next=${encodeURIComponent("/experts")}`} className="inline-flex h-12 items-center rounded-full bg-brand px-6 text-sm font-semibold shadow-glow transition hover:bg-brand-600">
                    Join free &amp; book
                  </Link>
                  <Link href={loginHref} className="inline-flex h-12 items-center gap-2 rounded-full border border-white/20 px-5 text-sm font-semibold transition hover:bg-white/10">
                    <Lock className="size-4" /> Log in to see prices
                  </Link>
                </>
              )}
            </div>
          </div>

          {/* Floating portrait mosaic */}
          <div className="relative hidden min-h-[460px] overflow-hidden lg:block">
            <div className="absolute inset-0 grid grid-cols-3 gap-3 p-6">
              {[0, 1, 2].map((col) => (
                <div key={col} className={cn("flex flex-col gap-3", col === 1 ? "-mt-16 animate-float" : col === 2 ? "mt-10" : "mt-2")} style={col === 1 ? { animationDelay: "-2s" } : undefined}>
                  {mosaic.filter((_, k) => k % 3 === col).map((e) => (
                    <Link key={e.id} href={`/experts/${e.slug}`} className="group relative block aspect-[4/5] overflow-hidden rounded-2xl ring-1 ring-white/10">
                      <Img src={e.photo ?? undefined} alt={e.name} className="size-full transition-transform duration-700 group-hover:scale-110" />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/90 to-transparent p-2.5">
                        <p className="truncate text-[12px] font-semibold">{e.name}</p>
                        <p className="truncate text-[10px] text-white/60">{EXPERT_TYPES.find((t) => t.key === e.type)?.short}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              ))}
            </div>
            <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-night to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-night to-transparent" />
          </div>
        </div>
      </section>

      {/* Ways to meet */}
      <section className="wrap">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {PLATFORMS.map((p, k) => {
            const on = platform === p.key;
            const inner = (
              <>
                <span className={cn("grid size-11 place-items-center rounded-2xl transition", on ? "bg-white text-brand" : "bg-brand-50 text-brand group-hover:bg-brand group-hover:text-white")}>
                  <PlatformIcon platform={p.key} className="size-5" />
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-[14px] font-semibold">
                    {p.label} {!signedIn && <Lock className="size-3 opacity-50" />}
                  </span>
                  <span className={cn("block text-[12px]", on ? "text-white/75" : "text-muted")}>{PLATFORM_COPY[p.key]}</span>
                </span>
              </>
            );
            const cls = cn(
              "group flex items-center gap-3 rounded-2xl border p-3 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-card",
              on ? "border-brand bg-brand text-white" : "border-line bg-white",
            );
            return (
              <Reveal key={p.key} delay={k * 0.05}>
                <Link href={signedIn ? hrefWith({ platform: on ? undefined : p.key }) : loginHref} className={cls} title={signedIn ? `Show experts on ${p.label}` : "Log in to filter by platform"}>
                  {inner}
                </Link>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* Filters + directory */}
      <section className="wrap">
        <div className="mb-5 rounded-2xl border border-line bg-white p-3 shadow-card sm:p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <nav aria-label="Expert types" className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
              <Link
                href={hrefWith({ type: undefined })}
                className={cn("inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition", !type ? "bg-ink text-white" : "bg-mist text-ink hover:bg-line")}
              >
                All <span className="text-[11px] opacity-60">{total}</span>
              </Link>
              {EXPERT_TYPES.map((t) => (
                <Link
                  key={t.key}
                  href={hrefWith({ type: t.key === type ? undefined : t.key })}
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition",
                    t.key === type ? "bg-brand text-white shadow-glow" : "bg-mist text-ink hover:bg-line",
                  )}
                >
                  <TypeIcon type={t.key} className="size-3.5" /> {t.label} <span className="text-[11px] opacity-60">{counts[t.key] ?? 0}</span>
                </Link>
              ))}
            </nav>
            <div className="flex flex-wrap items-center gap-3">
              <ExpertToggles signedIn={signedIn} />
              <form action="/experts" className="relative">
                {type && <input type="hidden" name="type" value={type} />}
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
                <input
                  name="q"
                  defaultValue={q}
                  placeholder="GST, trademark, FSSAI…"
                  aria-label="Search experts"
                  className="h-9 w-56 rounded-full border border-line bg-white pl-9 pr-3 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
                />
              </form>
            </div>
          </div>
        </div>

        {type && (
          <div className="mb-5 flex items-center gap-3 rounded-2xl bg-brand-50 p-4">
            <span className="grid size-11 place-items-center rounded-2xl bg-brand text-white">
              <TypeIcon type={type} className="size-5" />
            </span>
            <div>
              <p className="font-display text-lg font-bold">{EXPERT_TYPES.find((t) => t.key === type)?.label}</p>
              <p className="text-[13px] text-muted">{EXPERT_TYPES.find((t) => t.key === type)?.blurb}</p>
            </div>
          </div>
        )}

        {experts.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-line p-10 text-center">
            <p className="font-display text-xl font-bold">No experts match that yet</p>
            <p className="mt-1 text-[14px] text-muted">Try another speciality or clear the filters.</p>
            <Link href="/experts" className="mt-4 inline-flex h-10 items-center rounded-full bg-ink px-5 text-sm font-semibold text-white">
              Show everyone
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {experts.map((e, k) => (
              <Reveal key={e.id} delay={Math.min(k, 8) * 0.04} className="h-full">
                <ExpertCard e={e} platforms={platforms ? (platforms.get(e.id) ?? []) : null} loginHref={`/login?next=${encodeURIComponent(`/experts/${e.slug}`)}`} freeForMe={!!free?.eligible && e.free_first_session} />
              </Reveal>
            ))}
          </div>
        )}
        {!signedIn && experts.length > 0 && (
          <p className="mt-5 text-center text-[12px] text-faint">* First session free for members who joined in the last {windowDays} days, with experts who offer it.</p>
        )}
      </section>

      {/* Not sure who you need? */}
      <section className="wrap">
        <div className="rounded-3xl bg-mist p-6 sm:p-8">
          <p className="eyebrow text-brand">Not sure who you need?</p>
          <h2 className="mt-1 font-display text-[28px] font-extrabold tracking-tight sm:text-[34px]">Pick the problem — we&apos;ll show the person.</h2>
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {EXPERT_TYPES.map((t, k) => (
              <Reveal key={t.key} delay={(k % 3) * 0.05}>
                <Link href={hrefWith({ type: t.key, q: undefined })} className="group flex h-full items-start gap-3 rounded-2xl bg-white p-4 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-ink text-white transition group-hover:bg-brand">
                    <TypeIcon type={t.key} className="size-5" />
                  </span>
                  <span>
                    <span className="block text-[15px] font-semibold">{t.label}</span>
                    <span className="block text-[13px] text-muted">{t.blurb}</span>
                    <span className="mt-1 block text-[12px] font-semibold text-brand">{counts[t.key] ?? 0} experts →</span>
                  </span>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
