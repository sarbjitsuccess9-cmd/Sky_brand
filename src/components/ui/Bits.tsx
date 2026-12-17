import Link from "next/link";
import { ArrowRight, Star } from "lucide-react";
import "@/features/intent/editorial.css"; // magazine type scale (.mag-*), shared by every page that uses SectionHeading
import { cn } from "@/lib/utils";
import { discountPercent, formatINR, initials } from "@/lib/format";
import { resolveImage } from "@/lib/media";
import { webpOf } from "@/lib/mediaWebp";
import { Character, type CharacterPose } from "@/components/ui/characters";

/* Small display pieces shared across the site, Engine and Admin. */

type Tone = "brand" | "dark" | "light" | "ok" | "warn" | "sale" | "gold" | "muted" | "glass";
const tones: Record<Tone, string> = {
  brand: "bg-brand-50 text-brand-700 ring-brand/15",
  dark: "bg-ink text-white ring-ink",
  light: "bg-white text-ink ring-line",
  ok: "bg-ok/10 text-ok ring-ok/20",
  warn: "bg-warn/10 text-warn ring-warn/25",
  sale: "bg-sale text-white ring-sale",
  gold: "bg-gold text-ink ring-gold",
  muted: "bg-mist text-muted ring-line",
  glass: "bg-white/10 text-white ring-white/20 backdrop-blur",
};

export function Badge({ tone = "brand", className, children }: { tone?: Tone; className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset", tones[tone], className)}>
      {children}
    </span>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  accent,
  description,
  href,
  hrefLabel = "View all",
  dark,
  className,
}: {
  eyebrow?: string;
  title: string;
  accent?: string; // italic serif word(s) appended to the title
  description?: string;
  href?: string;
  hrefLabel?: string;
  dark?: boolean;
  className?: string;
}) {
  // Magazine hierarchy (Round 8 · I): kicker → big headline with an italic accent → one calm lede → link. Type scale lives in features/intent/editorial.css.
  return (
    <div className={cn("mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4 md:mb-12", className)}>
      <div className="max-w-3xl">
        {eyebrow && <p className={cn("mag-kicker", dark && "mag-kicker-dark")}>{eyebrow}</p>}
        <h2 className={cn("mag-title", eyebrow && "mt-3.5", dark ? "text-white" : "text-ink")}>
          {title} {accent && <span className={dark ? "mag-accent-grad" : "mag-accent"}>{accent}</span>}
        </h2>
        {description && <p className={cn("mag-lede mt-3 max-w-2xl", dark ? "text-white/65" : "text-muted")}>{description}</p>}
      </div>
      {href && (
        <Link href={href} className={cn("group inline-flex items-center gap-1.5 text-sm font-semibold", dark ? "text-white" : "text-brand")}>
          {hrefLabel}
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
        </Link>
      )}
    </div>
  );
}

export function Price({ price, regular, size = "md", className }: { price: unknown; regular?: unknown; size?: "sm" | "md" | "lg"; className?: string }) {
  const off = discountPercent(price, regular);
  return (
    <div className={cn("flex flex-wrap items-baseline gap-x-2", className)}>
      <span className={cn("font-display font-bold tracking-tight tabular-nums text-ink", size === "lg" ? "text-3xl" : size === "sm" ? "text-[15px]" : "text-lg")}>
        {formatINR(price)}
      </span>
      {off > 0 && (
        <>
          <span className="text-[13px] text-faint line-through tabular-nums">{formatINR(regular)}</span>
          <span className="text-[12px] font-semibold text-ok">{off}% off</span>
        </>
      )}
    </div>
  );
}

export function Rating({ value, count, className }: { value: unknown; count?: number; className?: string }) {
  const v = Number(value) || 0;
  return (
    <span className={cn("inline-flex items-center gap-1 text-[12px] text-muted", className)}>
      <Star className="size-3.5 fill-gold text-gold" aria-hidden />
      <span className="font-semibold text-ink">{v.toFixed(1)}</span>
      {count !== undefined && <span>({count.toLocaleString("en-IN")})</span>}
    </span>
  );
}

export function Avatar({ name, src, size = 36, className }: { name: string; src?: string | null; size?: number; className?: string }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={name} width={size} height={size} className={cn("shrink-0 rounded-full object-cover", className)} style={{ width: size, height: size }} />;
  }
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand to-night-3 font-semibold text-white", className)}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      aria-label={name}
    >
      {initials(name) || "S"}
    </span>
  );
}

export function EmptyState({ icon, title, body, action, character }: { icon?: React.ReactNode; title: string; body?: string; action?: React.ReactNode; /** TV: show Skye in this pose instead of the icon tile. */ character?: CharacterPose }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-mist/50 px-6 py-14 text-center">
      {character ? <Character pose={character} size={104} className="mb-2" /> : icon && <div className="mb-4 grid size-12 place-items-center rounded-2xl bg-white text-brand shadow-card">{icon}</div>}
      <h3 className="font-display text-lg font-bold">{title}</h3>
      {body && <p className="mt-1 max-w-sm text-sm text-muted">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("rounded-2xl border border-line bg-white", className)}>{children}</div>;
}

/** Plain <img> with sensible defaults (lazy, async decode, cover). Photos in /media with a .webp copy are offered as WebP (smaller, same picture). */
export function Img({ className, alt = "", src, ...p }: React.ImgHTMLAttributes<HTMLImageElement>) {
  const url = typeof src === "string" || src == null ? resolveImage(src) : src;
  const webp = typeof url === "string" ? webpOf(url) : null;
  // eslint-disable-next-line @next/next/no-img-element
  const img = <img alt={alt} loading="lazy" decoding="async" className={cn("object-cover", className)} src={url} {...p} />;
  // `contents`: the <picture> wrapper generates no box, so layout and CSS act on the <img> exactly as before.
  return webp ? (
    <picture className="contents">
      <source srcSet={webp} type="image/webp" />
      {img}
    </picture>
  ) : (
    img
  );
}
