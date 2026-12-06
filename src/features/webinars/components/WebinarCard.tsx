import Link from "next/link";
import { Globe2, MapPin, Star, Users, Video } from "lucide-react";
import { Avatar, Badge, Img } from "@/components/ui/Bits";
import { cn } from "@/lib/utils";
import { formatINR } from "@/lib/format";
import { COUNTRY_FLAG, hasEnded, isFull, isLive, kindLabel, modeLabel, placeLine, seatsLeft, topicLabel, utc, type WebinarCardData } from "../types";
import { dateShort, timeShort } from "../time";
import { LocalTime } from "./LocalTime";

/** The one webinar tile (list, sections, strip). Server component; only LocalTime is client. */
export function WebinarCard({ w, compact, className }: { w: WebinarCardData; compact?: boolean; className?: string }) {
  const s = utc(w.starts_at);
  const left = seatsLeft(w);
  const ended = hasEnded(w);
  const live = isLive(w);
  const full = isFull(w);
  const price = Number(w.price);
  const cta = ended ? (w.has_replay ? "Watch replay" : "View") : live ? "Join now" : full ? "Join waiting list" : "Register";
  return (
    <article className={cn("group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-white transition duration-300 hover:-translate-y-1 hover:shadow-lift", compact && "w-[280px] shrink-0 snap-start sm:w-[300px]", className)}>
      <Link href={`/webinars/${w.slug}`} className="relative block aspect-[16/9] overflow-hidden bg-night" aria-label={w.title}>
        <Img src={w.cover ?? "/media/banners/banner-education.jpg"} alt="" className="size-full object-cover transition duration-700 group-hover:scale-105" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-transparent to-transparent" />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {live && <span className="inline-flex items-center gap-1 rounded-full bg-sale px-2.5 py-0.5 text-[11px] font-bold text-white"><span className="size-1.5 animate-pulse rounded-full bg-white" /> LIVE</span>}
          {!live && w.is_promoted > 0 && <Badge tone="gold" className="bg-gold/90 text-ink ring-0">Featured</Badge>}
          <Badge tone="muted" className="bg-white/90 ring-0">{kindLabel(w.kind)}</Badge>
        </div>
        <div className="absolute right-3 top-3 grid min-w-12 place-items-center rounded-xl bg-white px-2 py-1 text-center shadow-card">
          <span className="font-mono text-[10px] font-semibold uppercase leading-none text-brand">{dateShort(s).split(" ")[1]}</span>
          <span className="font-display text-xl font-extrabold leading-tight text-ink">{dateShort(s).split(" ")[0]}</span>
        </div>
        <p className="absolute bottom-2.5 left-3 right-3 flex items-center gap-1.5 text-[12px] font-medium text-white">
          {w.mode === "online" ? <Video className="size-3.5" /> : <MapPin className="size-3.5" />}
          <span className="truncate">{COUNTRY_FLAG[w.country_code] ?? ""} {placeLine(w)}</span>
        </p>
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <p className="eyebrow text-brand">{topicLabel(w.topic)} · {w.language}</p>
        <h3 className="mt-1 font-display text-[17px] font-bold leading-snug tracking-tight">
          <Link href={`/webinars/${w.slug}`} className="line-clamp-2 hover:text-brand">{w.title}</Link>
        </h3>
        <p className="mt-2 text-[13px] text-muted">
          <LocalTime startsAt={w.starts_at} />
        </p>
        {!compact && w.summary && <p className="mt-2 line-clamp-2 text-[13px] text-muted">{w.summary}</p>}
        <div className="mt-3 flex items-center gap-2 text-[12px] text-muted">
          <Avatar name={w.host_name} src={w.host_photo} size={26} />
          <span className="min-w-0 truncate">{w.host_name}</span>
          {w.mode !== "offline" && w.country_code !== "IN" && <Globe2 className="ml-auto size-3.5 shrink-0" aria-label={modeLabel(w.mode)} />}
        </div>
        <div className="mt-auto flex items-center justify-between gap-3 pt-4">
          <div className="min-w-0 text-[12px]">
            <p className="font-display text-[17px] font-bold text-ink">{price > 0 ? formatINR(price) : <span className="text-ok">Free</span>}</p>
            {!ended && (
              <p className={cn("flex items-center gap-1", left !== null && left <= 10 ? "font-semibold text-sale" : "text-muted")}>
                <Users className="size-3" />
                {left === null ? `${w.seats_taken} going` : full ? "Full · waiting list" : `${left} seats left`}
              </p>
            )}
            {ended && w.has_replay > 0 && <p className="flex items-center gap-1 text-muted"><Star className="size-3" /> Replay & slides</p>}
          </div>
          <Link href={`/webinars/${w.slug}`} className={cn("inline-flex h-10 shrink-0 items-center rounded-full px-5 text-[13px] font-semibold transition active:scale-[0.97]", ended ? "border border-line hover:border-ink" : "bg-brand text-white shadow-glow hover:bg-brand-600")}>
            {cta}
          </Link>
        </div>
        <span className="sr-only">{timeShort(s)} IST</span>
      </div>
    </article>
  );
}
