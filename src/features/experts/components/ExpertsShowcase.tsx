import Link from "next/link";
import { ArrowRight, Gift, MessageCircle, Phone, Star } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { getSettings } from "@/lib/settings";
import { countExpertsByType, freeWindowDays, listExperts } from "../queries";
import { EXPERT_TYPES, PLATFORMS, typeLabel, type Expert } from "../types";
import { PlatformIcon } from "./PlatformIcon";
import { TypeIcon } from "./TypeIcon";

/** "Stuck on a form? Talk to a person — today." band for /you — real expert profiles, one per speciality. */
export async function ExpertsShowcase() {
  const [all, counts, windowDays, settings] = await Promise.all([listExperts({ limit: 40 }), countExpertsByType(), freeWindowDays(), getSettings()]);
  // One face per speciality first, then fill up to six.
  const seen = new Set<string>();
  const picks: Expert[] = [];
  for (const e of all) if (!seen.has(e.type) && picks.length < 6) (seen.add(e.type), picks.push(e));
  for (const e of all) if (picks.length < 6 && !picks.includes(e)) picks.push(e);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <section className="wrap">
      <div className="relative isolate overflow-hidden rounded-3xl bg-night p-6 text-white sm:p-10 lg:p-12">
        <div className="absolute -right-20 -top-20 -z-10 size-96 rounded-full bg-brand/30 blur-[100px]" />
        <div className="absolute -bottom-28 left-1/3 -z-10 size-80 rounded-full bg-glow/10 blur-[110px]" />
        <div className="grid gap-8 lg:grid-cols-[1fr_1.15fr] lg:items-center">
          <div>
            <p className="eyebrow text-glow">Humans, not tickets</p>
            <h2 className="mt-2 font-display text-[32px] font-extrabold leading-[1.04] tracking-tight sm:text-[44px]">
              Stuck on a form? Talk to a person — <span className="font-serif font-normal italic text-gradient">today.</span>
            </h2>
            <p className="mt-3 max-w-lg text-[15px] text-white/70">
              {total} experts — business coaches, documentation guides, CAs, lawyers, marketers and tech people. Meet them the way that fits your day.
            </p>

            <div className="mt-5 flex flex-wrap gap-2">
              {PLATFORMS.map((p) => (
                <span key={p.key} className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1.5 text-[12px] text-white/80 ring-1 ring-white/10">
                  <PlatformIcon platform={p.key} className="size-3.5 text-glow" /> {p.label}
                </span>
              ))}
            </div>

            <div className="no-scrollbar -mx-1 mt-5 flex gap-2 overflow-x-auto px-1 pb-1 lg:flex-wrap lg:overflow-visible">
              {EXPERT_TYPES.map((t) => (
                <Link
                  key={t.key}
                  href={`/experts?type=${t.key}`}
                  className="group inline-flex shrink-0 items-center gap-2 rounded-2xl bg-white/[0.04] px-3 py-2 text-[12px] ring-1 ring-white/10 transition hover:bg-white hover:text-ink"
                >
                  <TypeIcon type={t.key} className="size-4 text-glow transition group-hover:text-brand" />
                  {t.label}
                  <span className="text-white/40 group-hover:text-muted">{counts[t.key] ?? 0}</span>
                </Link>
              ))}
            </div>

            <p className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-ok/15 px-3.5 py-2 text-[13px] ring-1 ring-ok/30">
              <Gift className="size-4 text-ok" /> First session free for {windowDays} days after you join
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/experts" className="group inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-sm font-semibold shadow-glow transition hover:bg-brand-600">
                Meet the experts <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
              </Link>
              {settings.support_phone && (
                <a href={`tel:${settings.support_phone.replace(/[^\d+]/g, "")}`} className="inline-flex h-12 items-center gap-2 rounded-full border border-white/20 px-5 text-sm transition hover:bg-white/10">
                  <Phone className="size-4 text-glow" /> {settings.support_phone}
                </a>
              )}
              {settings.support_whatsapp && (
                <a href={`https://wa.me/${settings.support_whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="inline-flex h-12 items-center gap-2 rounded-full border border-white/20 px-5 text-sm transition hover:bg-white/10">
                  <MessageCircle className="size-4 text-glow" /> WhatsApp
                </a>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {picks.map((e) => (
              <Link
                key={e.id}
                href={`/experts/${e.slug}`}
                className="group relative block overflow-hidden rounded-2xl bg-white/5 ring-1 ring-white/10 transition-all duration-500 hover:-translate-y-1 hover:ring-glow/50"
              >
                <div className="relative aspect-[4/5] overflow-hidden">
                  <Img src={e.photo ?? undefined} alt={e.name} className="size-full transition-transform duration-700 group-hover:scale-110" />
                  <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/10 to-transparent" />
                  <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full bg-ink/60 px-2 py-1 text-[10px] font-semibold backdrop-blur">
                    <span className="relative flex size-1.5">
                      <span className="absolute inline-flex size-full animate-ping rounded-full bg-ok opacity-75" />
                      <span className="relative inline-flex size-1.5 rounded-full bg-ok" />
                    </span>
                    Available today
                  </span>
                  <div className="absolute inset-x-0 bottom-0 p-3">
                    <p className="flex items-center gap-1 text-[11px] text-white/70">
                      <Star className="size-3 fill-gold text-gold" /> {e.rating.toFixed(1)} · {e.years_experience} yrs
                    </p>
                    <p className="truncate text-[14px] font-semibold">{e.name}</p>
                    <p className="truncate text-[11px] text-glow">{typeLabel(e.type)}</p>
                  </div>
                  <div className="absolute inset-0 flex flex-col justify-end bg-ink/90 p-3 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-glow">Helps with</p>
                    <ul className="mt-1.5 space-y-1 text-[12px] text-white/85">
                      {e.provides.slice(0, 3).map((p) => (
                        <li key={p} className="line-clamp-1">· {p}</li>
                      ))}
                    </ul>
                    <span className="mt-2 text-[12px] font-semibold text-white">View & book →</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
