import { ArrowUpRight, Megaphone } from "lucide-react";
import { cn } from "@/lib/utils";

// One ad creative, always labelled "Sponsored". Used for the live slots (wrapped in a link to /ads/go/<ref>), the advertiser's live
// preview and the admin review screen. Server/client safe (no hooks).
export type CreativeView = {
  format: "image" | "video" | "text";
  headline: string;
  body?: string;
  cta?: string;
  image?: string | null;
  video?: string | null;
  advertiser?: string;
  w?: number;
  h?: number;
};

export function AdCard({ ad, className, as: Tag = "div", href, ...rest }: { ad: CreativeView; className?: string; as?: "div" | "a"; href?: string } & React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  const wide = (ad.w ?? 728) / (ad.h ?? 90) >= 3;
  const media = ad.format !== "text" && (ad.image || ad.video);
  const cta = ad.cta || "Learn more";
  const props = Tag === "a" ? { href, rel: "sponsored nofollow noopener", ...rest } : {};
  const Comp = Tag as React.ElementType;
  if (wide) {
    return (
      <Comp {...props} className={cn("group relative flex min-h-[96px] w-full items-stretch overflow-hidden rounded-2xl border border-line bg-white text-left shadow-card transition hover:border-brand/40", className)}>
        <span className="absolute left-2.5 top-2 z-10 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-ink ring-1 ring-ink/10"><Megaphone className="size-3" aria-hidden /> Sponsored</span>
        {media ? (
          <div className="relative hidden w-[34%] min-w-[130px] max-w-[260px] shrink-0 bg-mist sm:block">
            {ad.format === "video" && ad.video ? (
              <video src={ad.video} poster={ad.image ?? undefined} autoPlay muted loop playsInline preload="metadata" className="absolute inset-0 size-full object-cover" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={ad.image ?? ""} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
            )}
          </div>
        ) : (
          <div className="hidden w-2 shrink-0 bg-gradient-to-b from-brand to-glow sm:block" />
        )}
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 pt-8 sm:pt-3">
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 font-display text-[15px] font-bold leading-snug tracking-tight text-ink sm:text-[17px]">{ad.headline}</p>
            {ad.body && <p className="mt-0.5 line-clamp-2 text-[12.5px] text-muted sm:text-[13px]">{ad.body}</p>}
            {ad.advertiser && <p className="mt-1 text-[11px] text-faint">by {ad.advertiser}</p>}
          </div>
          <span className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-brand px-4 text-[13px] font-semibold text-white transition group-hover:bg-brand-600">{cta} <ArrowUpRight className="size-3.5" aria-hidden /></span>
        </div>
      </Comp>
    );
  }
  return (
    <Comp {...props} className={cn("group relative flex w-full flex-col overflow-hidden rounded-2xl border border-line bg-white text-left shadow-card transition hover:border-brand/40", className)}>
      <span className="absolute left-2.5 top-2.5 z-10 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-ink ring-1 ring-ink/10"><Megaphone className="size-3" aria-hidden /> Sponsored</span>
      {media ? (
        <div className="relative aspect-[3/2] w-full bg-mist">
          {ad.format === "video" && ad.video ? (
            <video src={ad.video} poster={ad.image ?? undefined} autoPlay muted loop playsInline preload="metadata" className="absolute inset-0 size-full object-cover" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={ad.image ?? ""} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
          )}
        </div>
      ) : (
        <div className="grid aspect-[3/1] place-items-center bg-gradient-to-br from-brand to-glow text-white"><Megaphone className="size-7 opacity-70" aria-hidden /></div>
      )}
      <div className="flex flex-1 flex-col gap-1 p-3.5">
        <p className="line-clamp-2 font-display text-[15px] font-bold leading-snug tracking-tight text-ink">{ad.headline}</p>
        {ad.body && <p className="line-clamp-3 text-[13px] text-muted">{ad.body}</p>}
        {ad.advertiser && <p className="text-[11px] text-faint">by {ad.advertiser}</p>}
        <span className="mt-auto inline-flex h-8 w-fit items-center gap-1 pt-2 text-[13px] font-semibold text-brand">{cta} <ArrowUpRight className="size-3.5" aria-hidden /></span>
      </div>
    </Comp>
  );
}
