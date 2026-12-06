import Link from "next/link";
import { BadgeCheck, MapPin, Sparkles, Star } from "lucide-react";
import { Avatar } from "@/components/ui/Bits";
import { formatCompact, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { bandLabel, deliverableLabel, languageLabel, nicheLabel, platformMeta, STATUS, type EngagementStatus } from "../config";
import type { Channel, CreatorCard as Card } from "../queries";

export function PlatformBadge({ platform, followers, className }: { platform: string; followers?: number; className?: string }) {
  const m = platformMeta(platform);
  if (!m) return null;
  const Icon = m.icon;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full py-0.5 pl-1.5 pr-2 text-[11px] font-semibold text-white", className)} style={{ background: m.color }} title={m.label}>
      <Icon className="size-3" aria-hidden />
      {m.label.replace(" (Twitter)", "")}
      {followers != null && <span className="font-normal opacity-85">{formatCompact(followers)}</span>}
    </span>
  );
}

export function StatusPill({ status, className }: { status: string; className?: string }) {
  const s = STATUS[status as EngagementStatus];
  const tone = { brand: "bg-brand/10 text-brand", warn: "bg-warn/15 text-warn", ok: "bg-ok/12 text-ok", muted: "bg-black/5 text-muted", sale: "bg-sale/10 text-sale" }[s?.tone ?? "muted"];
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold", tone, className)}>{s?.label ?? status}</span>;
}

export const lowestRate = (c: { rates: { price: number }[] }) => (c.rates.length ? Math.min(...c.rates.map((r) => r.price)) : null);

/** Public creator tile. No phone / email anywhere — contact goes through briefs and Sky's requests. `footer` = brand-side actions. */
export function CreatorCard({ c, footer, href, dark }: { c: Card; footer?: React.ReactNode; href?: string; dark?: boolean }) {
  const low = lowestRate(c);
  const link = href ?? `/influencers/${c.slug}`;
  return (
    <article className={cn("group relative flex h-full flex-col overflow-hidden rounded-2xl border bg-white text-ink transition duration-300 hover:-translate-y-1 hover:shadow-lift", dark ? "border-white/10" : "border-line", c.is_promoted && "ring-1 ring-gold/60")}>
      {c.is_promoted && (
        <span className="absolute right-3 top-3 z-10 inline-flex items-center gap-1 rounded-full bg-gold px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-ink">
          <Sparkles className="size-3" /> Featured
        </span>
      )}
      <Link href={link} className="flex flex-1 flex-col p-4">
        <div className="flex items-center gap-3">
          <Avatar name={c.display_name} src={c.avatar_url} size={56} className="ring-2 ring-white" />
          <div className="min-w-0">
            <h3 className="flex items-center gap-1 truncate font-display text-[16px] font-bold tracking-tight">
              {c.display_name}
              {c.is_verified && <BadgeCheck className="size-4 shrink-0 text-brand" aria-label="Verified by Sky" />}
            </h3>
            <p className="flex items-center gap-1 truncate text-[12px] text-muted">
              <MapPin className="size-3" /> {[c.city, c.state].filter(Boolean).join(", ") || "India"}
            </p>
          </div>
        </div>
        {c.headline && <p className="mt-3 line-clamp-2 text-[13.5px] leading-snug text-ink/80">{c.headline}</p>}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {c.channels.slice(0, 3).map((ch: Channel) => (
            <PlatformBadge key={ch.platform} platform={ch.platform} followers={ch.followers} />
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {c.niches.slice(0, 3).map((n) => (
            <span key={n} className="rounded-full bg-mist px-2 py-0.5 text-[11px] font-medium text-muted">{nicheLabel(n)}</span>
          ))}
        </div>
        <p className="mt-2 text-[11.5px] text-muted">{c.languages.slice(0, 3).map(languageLabel).join(" · ")}</p>
        <div className="mt-auto flex items-end justify-between border-t border-line pt-3 text-[12px] text-muted" style={{ marginTop: 14 }}>
          <div>
            <p className="font-display text-[15px] font-bold text-ink">{formatCompact(c.followers_total)} <span className="text-[11px] font-medium text-muted">followers</span></p>
            <p>{bandLabel(c.followers_band).split(" · ")[0]}</p>
          </div>
          <div className="text-right">
            {c.rating_count > 0 ? (
              <p className="inline-flex items-center gap-1 text-ink"><Star className="size-3.5 fill-gold text-gold" /><b>{c.rating_avg.toFixed(1)}</b> <span className="text-muted">({c.rating_count})</span></p>
            ) : (
              <p>New creator</p>
            )}
            {low != null && <p>from <b className="text-ink">{formatINR(low)}</b></p>}
          </div>
        </div>
      </Link>
      {footer && <div className="border-t border-line bg-mist/50 px-4 py-3">{footer}</div>}
    </article>
  );
}

export function RateList({ rates }: { rates: { deliverable: string; price: number }[] }) {
  if (!rates.length) return <p className="text-[13px] text-muted">Rates on request — send a brief to get a quote.</p>;
  return (
    <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
      {rates.map((r) => (
        <li key={r.deliverable} className="flex items-center justify-between px-4 py-3 text-[14px]">
          <span>{deliverableLabel(r.deliverable)}</span>
          <b className="font-display">{formatINR(r.price)}</b>
        </li>
      ))}
    </ul>
  );
}
