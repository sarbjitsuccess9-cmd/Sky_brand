import Link from "next/link";
import { ChevronRight, Clock, Play } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { formatDate } from "@/lib/format";
import { resolveImage } from "@/lib/media";
import { absUrl } from "../site";
import type { Post } from "../queries";

export function Crumbs({ items }: { items: { name: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-[12px] text-muted">
      {items.map((c, i) => (
        <span key={c.name} className="flex items-center gap-1">
          {c.href ? <Link href={c.href} className="hover:text-brand">{c.name}</Link> : <span className="text-ink/70">{c.name}</span>}
          {i < items.length - 1 && <ChevronRight className="size-3" />}
        </span>
      ))}
    </nav>
  );
}

export const TYPE_LABEL: Record<string, string> = { post: "Article", vlog: "Vlog", faq: "FAQ", guide: "Guide", comparison: "Comparison", news: "News" };

export function PostCard({ p }: { p: Post }) {
  const img = p.poster || p.hero_image;
  return (
    <Link href={`/blog/${p.slug}`} className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-card transition hover:-translate-y-1 hover:shadow-lift">
      <div className="relative aspect-[16/9] overflow-hidden bg-mist">
        <Img src={img ?? undefined} alt="" className="size-full transition duration-500 group-hover:scale-105" />
        {p.type === "vlog" && <span className="absolute left-3 top-3 grid size-9 place-items-center rounded-full bg-brand text-white shadow-glow"><Play className="size-4 fill-current" /></span>}
        <span className="absolute bottom-3 left-3 rounded-full bg-night/80 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur">{TYPE_LABEL[p.type]}</span>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <p className="eyebrow text-brand">{p.category}</p>
        <h3 className="mt-1.5 font-display text-lg font-bold leading-snug tracking-tight text-ink group-hover:text-brand">{p.title}</h3>
        {p.summary && <p className="mt-2 line-clamp-3 text-[14px] leading-relaxed text-muted">{p.summary}</p>}
        <p className="mt-auto flex items-center gap-1.5 pt-4 text-[12px] text-faint"><Clock className="size-3.5" /> {p.reading_minutes} min · {formatDate(p.updated_at ?? p.published_at)}</p>
      </div>
    </Link>
  );
}

export function KeyTakeaways({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <aside aria-label="Key takeaways" className="mt-6 rounded-2xl border border-brand/20 bg-brand-50 p-5">
      <p className="eyebrow text-brand">Key takeaways</p>
      <ul className="mt-3 space-y-2">
        {items.map((t) => (
          <li key={t} className="flex gap-2.5 text-[15px] leading-relaxed text-ink/90"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" />{t}</li>
        ))}
      </ul>
    </aside>
  );
}

export function Toc({ items }: { items: { id: string; text: string; level: number }[] }) {
  if (items.length < 3) return null;
  return (
    <nav aria-label="Table of contents" className="rounded-2xl border border-line bg-white p-4">
      <p className="eyebrow mb-2 text-muted">On this page</p>
      <ol className="space-y-1.5 text-[13.5px]">
        {items.map((h) => (
          <li key={h.id} className={h.level === 3 ? "pl-3" : ""}><a href={`#${h.id}`} className="text-ink/75 hover:text-brand">{h.text}</a></li>
        ))}
      </ol>
    </nav>
  );
}

/** Video with its written version beside it: all text is in the HTML (server-rendered), so crawlers and AI read it. */
export function VideoWithTranscript({ p }: { p: Post }) {
  if (!p.video_url) return null;
  return (
    <section className="mt-6 grid gap-4 lg:grid-cols-[1.35fr_1fr]" aria-label="Video and transcript">
      <div className="overflow-hidden rounded-2xl bg-night shadow-lift">
        <video className="aspect-video w-full" controls preload="metadata" playsInline poster={resolveImage(p.poster || p.hero_image)}>
          <source src={p.video_url} type="video/mp4" />
          {p.transcript && <track kind="captions" />}
        </video>
      </div>
      {p.transcript && (
        <details open className="group rounded-2xl border border-line bg-white p-4">
          <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-ink">Transcript <span className="text-[12px] font-normal text-muted group-open:hidden">show</span><span className="hidden text-[12px] font-normal text-muted group-open:inline">hide</span></summary>
          <div className="mt-3 max-h-80 space-y-3 overflow-y-auto pr-2 text-[14px] leading-relaxed text-ink/85">
            {p.transcript.split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)}
          </div>
        </details>
      )}
    </section>
  );
}

export function ShareRow({ path, title }: { path: string; title: string }) {
  const u = encodeURIComponent(absUrl(path));
  const t = encodeURIComponent(title);
  const links = [
    ["WhatsApp", `https://wa.me/?text=${t}%20${u}`],
    ["X", `https://twitter.com/intent/tweet?text=${t}&url=${u}`],
    ["LinkedIn", `https://www.linkedin.com/sharing/share-offsite/?url=${u}`],
    ["Facebook", `https://www.facebook.com/sharer/sharer.php?u=${u}`],
  ];
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[12px] font-semibold text-muted">Share</span>
      {links.map(([n, h]) => <a key={n} href={h} target="_blank" rel="noopener noreferrer" className="rounded-full border border-line px-3 py-1 text-[12px] font-medium text-ink hover:border-brand hover:text-brand">{n}</a>)}
    </div>
  );
}

export function FaqList({ items, heading }: { items: { q: string; a: React.ReactNode }[]; heading?: string }) {
  if (!items.length) return null;
  return (
    <section className="mt-10">
      {heading && <h2 className="font-display text-2xl font-bold tracking-tight text-ink">{heading}</h2>}
      <div className="mt-4 divide-y divide-line rounded-2xl border border-line bg-white">
        {items.map((f) => (
          <details key={f.q} className="group p-4">
            <summary className="flex cursor-pointer list-none items-start justify-between gap-4 text-[15px] font-semibold text-ink">{f.q}<span className="mt-0.5 text-brand transition group-open:rotate-45">+</span></summary>
            <div className="mt-2 text-[15px] leading-relaxed text-ink/80">{f.a}</div>
          </details>
        ))}
      </div>
    </section>
  );
}

export function PageHero({ eyebrow, title, accent, intro, crumbs }: { eyebrow: string; title: string; accent?: string; intro?: string; crumbs?: { name: string; href?: string }[] }) {
  return (
    <section className="relative overflow-hidden bg-night text-white">
      <div className="absolute -right-24 -top-24 size-[420px] rounded-full bg-brand/25 blur-[120px]" />
      <div className="wrap relative py-10 sm:py-14">
        {crumbs && <div className="mb-4 [&_a]:text-white/60 [&_span]:text-white/60 [&_svg]:text-white/40"><Crumbs items={crumbs} /></div>}
        <p className="eyebrow text-glow">{eyebrow}</p>
        <h1 className="mt-2 max-w-4xl font-display text-[32px] font-bold leading-[1.05] tracking-[-0.03em] sm:text-5xl">{title} {accent && <span className="font-serif font-normal italic text-gradient">{accent}</span>}</h1>
        {intro && <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-white/70">{intro}</p>}
      </div>
    </section>
  );
}
