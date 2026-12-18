import type { Metadata } from "next";
import { buildMetadata } from "@/features/seo/metadata";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BadgeCheck, ExternalLink, MapPin, Megaphone, ShieldCheck, Star } from "lucide-react";
import { Avatar } from "@/components/ui/Bits";
import { formatCompact, timeAgo } from "@/lib/format";
import { getSession } from "@/lib/session";
import { bandLabel, languageLabel, nicheLabel, platformMeta } from "@/features/influencers/config";
import { creatorBySlug } from "@/features/influencers/queries";
import { PlatformBadge, RateList } from "@/features/influencers/components/Bits";

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await creatorBySlug((await params).slug);
  return c ? buildMetadata({ title: `${c.display_name}: creator profile`, description: c.headline ? `${c.headline}. Creator on Sky Brand: see channels, topics and work with them on a brief.` : `${c.display_name} is a creator on Sky Brand: see channels, topics and hire them for a brand brief.`, path: `/influencers/${c.slug}`, kicker: "Creator" }) : { title: "Creator", robots: { index: false } };
}

export default async function CreatorProfile({ params }: Props) {
  const slug = (await params).slug;
  const [c, s] = await Promise.all([creatorBySlug(slug), getSession()]);
  if (!c) notFound();
  const base = s?.role === "vendor" || s?.role === "retailer" ? "/seller/influencers" : "/engine/influencers";
  const briefHref = s && ["entrepreneur", "vendor", "retailer"].includes(s.role) ? `${base}?brief=${c.id}` : `/login?as=business&next=${encodeURIComponent(`/engine/influencers?brief=${c.id}`)}`;
  return (
    <div className="wrap pb-24 pt-6">
      <Link href="/influencers#creators" className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted hover:text-ink"><ArrowLeft className="size-4" /> All creators</Link>
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <header className="flex flex-wrap items-center gap-4 rounded-3xl border border-line bg-white p-5 sm:p-7">
            <Avatar name={c.display_name} src={c.avatar_url} size={92} className="ring-4 ring-brand/10" />
            <div className="min-w-0 flex-1 basis-60">
              <h1 className="flex items-center gap-2 font-display text-[28px] font-extrabold leading-tight tracking-tight">
                {c.display_name} {c.is_verified && <BadgeCheck className="size-6 text-brand" aria-label="Verified by Sky" />}
              </h1>
              {c.headline && <p className="mt-1 text-[15px] text-ink/80">{c.headline}</p>}
              <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
                <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" /> {[c.city, c.state].filter(Boolean).join(", ")}</span>
                <span><b className="text-ink">{formatCompact(c.followers_total)}</b> followers · {bandLabel(c.followers_band).split(" · ")[0]}</span>
                {c.rating_count > 0 && <span className="inline-flex items-center gap-1"><Star className="size-3.5 fill-gold text-gold" /><b className="text-ink">{c.rating_avg.toFixed(1)}</b> ({c.rating_count} brand ratings)</span>}
                <span>{c.campaigns_done} campaigns</span>
              </p>
            </div>
          </header>
          {c.bio && <section className="rounded-2xl border border-line bg-white p-5"><h2 className="font-display text-[17px] font-bold">About</h2><p className="mt-2 whitespace-pre-line text-[14.5px] leading-relaxed text-ink/80">{c.bio}</p></section>}
          <section className="rounded-2xl border border-line bg-white p-5">
            <h2 className="font-display text-[17px] font-bold">Channels</h2>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {c.channels.map((ch) => (
                <li key={ch.platform}>
                  <a href={ch.url} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center justify-between gap-3 rounded-xl border border-line p-3 transition hover:border-ink">
                    <span className="flex min-w-0 items-center gap-2.5"><PlatformBadge platform={ch.platform} /><span className="truncate text-[13.5px] font-medium">{ch.handle}</span></span>
                    <span className="flex shrink-0 items-center gap-1.5 text-[12.5px] text-muted">{formatCompact(ch.followers)} <ExternalLink className="size-3.5" aria-label={`Open ${platformMeta(ch.platform)?.label}`} /></span>
                  </a>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {c.niches.map((n) => <span key={n} className="rounded-full bg-brand/10 px-2.5 py-1 text-[12px] font-medium text-brand">{nicheLabel(n)}</span>)}
              {c.languages.map((n) => <span key={n} className="rounded-full bg-mist px-2.5 py-1 text-[12px] font-medium text-muted">{languageLabel(n)}</span>)}
            </div>
          </section>
          {c.samples.length > 0 && (
            <section className="rounded-2xl border border-line bg-white p-5">
              <h2 className="font-display text-[17px] font-bold">Sample work</h2>
              <ul className="mt-3 space-y-2">
                {c.samples.map((x) => (
                  <li key={x.id}><a href={x.url} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center justify-between rounded-xl bg-mist px-4 py-3 text-[14px] hover:bg-brand/10"><span className="truncate">{x.title || (x.kind === "upload" ? "Portfolio file" : x.url)}</span><ExternalLink className="size-4 shrink-0 text-muted" /></a></li>
                ))}
              </ul>
            </section>
          )}
          {c.reviews.length > 0 && (
            <section className="rounded-2xl border border-line bg-white p-5">
              <h2 className="font-display text-[17px] font-bold">What brands say</h2>
              <ul className="mt-3 space-y-3">
                {c.reviews.map((r, i) => (
                  <li key={i} className="rounded-xl bg-mist p-4 text-[14px]">
                    <p className="flex items-center gap-1 font-semibold">{Array.from({ length: r.rating }).map((_, k) => <Star key={k} className="size-3.5 fill-gold text-gold" />)} <span className="ml-1 text-[12px] font-normal text-muted">{r.brand_name} · {timeAgo(r.created_at)}</span></p>
                    {r.comment && <p className="mt-1 text-ink/80">&ldquo;{r.comment}&rdquo;</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="space-y-4 rounded-3xl border border-line bg-white p-5">
            <h2 className="font-display text-[17px] font-bold">Rate card</h2>
            <RateList rates={c.rates} />
            <Link href={briefHref} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand text-[15px] font-semibold text-white shadow-glow transition hover:bg-brand-600 active:scale-95"><Megaphone className="size-4" /> Brief this creator</Link>
            <p className="flex gap-2 text-[12px] leading-snug text-muted"><ShieldCheck className="size-4 shrink-0 text-ok" /> Contact stays inside Sky. You pay into Sky&apos;s hold; the creator is paid after you approve the video.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
