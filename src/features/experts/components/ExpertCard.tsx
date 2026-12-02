import Link from "next/link";
import { ArrowUpRight, Gift, Lock, MapPin, Star } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { typeLabel, platformLabel, type Expert, type ExpertPlatform } from "../types";
import { PlatformIcon } from "./PlatformIcon";

/**
 * Directory tile. `platforms` is null for logged-out visitors — the server never loaded prices for them,
 * so the card shows a lock instead.
 */
export function ExpertCard({ e, platforms, loginHref, freeForMe }: { e: Expert; platforms: ExpertPlatform[] | null; loginHref: string; freeForMe?: boolean }) {
  const from = platforms?.length ? Math.min(...platforms.map((p) => p.price_per_hour)) : null;
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-line bg-white transition-all duration-500 hover:-translate-y-1 hover:shadow-lift">
      <Link href={`/experts/${e.slug}`} className="relative block aspect-[4/5] overflow-hidden bg-mist" aria-label={`${e.name} — ${e.title}`}>
        <Img src={e.photo ?? undefined} alt={e.name} className="size-full transition-transform duration-[1.2s] ease-out group-hover:scale-110" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/20 to-transparent" />
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-ink backdrop-blur">{typeLabel(e.type)}</span>
        {e.free_first_session && (
          <span className={cn("absolute right-3 top-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold backdrop-blur", freeForMe ? "bg-ok text-white" : "bg-ink/70 text-white")}>
            <Gift className="size-3" /> {freeForMe ? "Free for you" : "1st session free*"}
          </span>
        )}
        <div className="absolute inset-x-0 bottom-0 p-4 text-white">
          <p className="flex items-center gap-1 text-[12px] text-white/80">
            <Star className="size-3.5 fill-gold text-gold" /> {e.rating.toFixed(1)} · {e.sessions_done.toLocaleString("en-IN")} sessions · {e.years_experience} yrs
          </p>
          <h3 className="mt-1 font-display text-xl font-bold leading-tight tracking-tight">{e.name}</h3>
          <p className="line-clamp-2 text-[13px] text-white/75">{e.title}</p>
        </div>
        {/* What they help with — slides up on hover */}
        <div className="absolute inset-x-0 bottom-0 translate-y-full bg-ink/95 p-4 text-white transition-transform duration-500 group-hover:translate-y-0">
          <p className="eyebrow text-glow">Helps you with</p>
          <ul className="mt-2 space-y-1 text-[13px] text-white/85">
            {e.provides.slice(0, 4).map((p) => (
              <li key={p} className="flex gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-glow" /> {p}
              </li>
            ))}
          </ul>
          <span className="mt-3 inline-flex items-center gap-1 text-[13px] font-semibold text-glow">
            View profile <ArrowUpRight className="size-4" />
          </span>
        </div>
      </Link>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex flex-wrap gap-1.5">
          {e.provides.slice(0, 2).map((p) => (
            <span key={p} className="truncate rounded-full bg-mist px-2.5 py-1 text-[11px] font-medium text-muted">
              {p}
            </span>
          ))}
        </div>
        <p className="flex items-center gap-1 text-[12px] text-muted">
          <MapPin className="size-3.5" /> {e.city} · {e.languages?.split(",").slice(0, 2).join(", ")}
        </p>
        <div className="mt-auto">
          {platforms ? (
            <div className="flex items-center justify-between gap-2 rounded-2xl bg-brand-50 px-3 py-2.5">
              <div className="flex items-center gap-1.5">
                {platforms.map((p) => (
                  <span key={p.platform} title={`${platformLabel(p.platform)} · ${formatINR(p.price_per_hour)}/hr`} className="grid size-8 place-items-center rounded-full bg-white text-brand shadow-card">
                    <PlatformIcon platform={p.platform} className="size-4" />
                  </span>
                ))}
              </div>
              {from != null && (
                <p className="text-right text-[11px] leading-tight text-muted">
                  from <span className="block font-display text-[15px] font-bold text-ink">{formatINR(from)}/hr</span>
                </p>
              )}
            </div>
          ) : (
            <Link href={loginHref} className="flex items-center justify-between gap-2 rounded-2xl border border-dashed border-line px-3 py-2.5 text-[12px] font-medium text-muted transition hover:border-brand hover:text-brand">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="size-3.5" /> Log in to see prices &amp; book
              </span>
              <ArrowUpRight className="size-4" />
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
