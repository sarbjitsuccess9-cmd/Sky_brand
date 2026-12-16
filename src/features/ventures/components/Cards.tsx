import Link from "next/link";
import { ArrowRight, Info, Rocket } from "lucide-react";
import { Badge } from "@/components/ui/Bits";
import { cn } from "@/lib/utils";
import type { VentureCardRow } from "../queries";
import { HONEST_NOTE, STATUS_LABEL, STATUS_TONE } from "../lib";
import { VentureArt } from "./art";
import { PickButton } from "./Public";

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return <Badge tone={STATUS_TONE[status] ?? "muted"} className={className}>{STATUS_LABEL[status] ?? status}</Badge>;
}

/** The only venture tile. The art is generated from the venture's motif, so a card never has a broken image. */
export function VentureCard({ v, picked, href, className }: { v: VentureCardRow; picked?: boolean; href?: string; className?: string }) {
  return (
    <article className={cn("group relative overflow-hidden rounded-3xl border border-line bg-white transition hover:-translate-y-1 hover:shadow-lift", className)}>
      <Link href={href ?? `/future/${v.slug}`} className="block">
        <div className="relative aspect-[16/9] overflow-hidden bg-night">
          <VentureArt motif={v.motif} label="" className="size-full transition-transform duration-700 group-hover:scale-105" />
          <StatusBadge status={v.status} className="absolute left-3 top-3 bg-white" />
        </div>
        <div className="p-4 sm:p-5">
          <p className="eyebrow text-brand">{v.category_name}</p>
          <h3 className="mt-1 font-display text-[19px] font-bold leading-tight tracking-tight">{v.name}</h3>
          <p className="mt-1.5 line-clamp-2 text-[14px] text-muted">{v.tagline}</p>
          {v.replaces_label && <p className="mt-3 text-[12px] text-faint">Modernises: {v.replaces_label}</p>}
          <span className="mt-3 inline-flex items-center gap-1 text-[13px] font-semibold text-brand">See how it works <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-1" /></span>
        </div>
      </Link>
      {picked !== undefined && <PickButton slug={v.slug} picked={picked} className="absolute right-3 top-3 shadow-card" />}
    </article>
  );
}

export function HonestNote({ className }: { className?: string }) {
  return (
    <p className={cn("flex items-start gap-2 rounded-2xl bg-mist p-3.5 text-[12.5px] leading-relaxed text-muted", className)}>
      <Info className="mt-0.5 size-4 shrink-0" /> {HONEST_NOTE}
    </p>
  );
}

/** Small banner for the home page, YOU page and Engine. */
export function FutureTeaser({ variant = "site", href = "/future" }: { variant?: "site" | "engine"; href?: string }) {
  return (
    <section className={cn(variant === "site" ? "wrap" : "")}>
      <Link href={href} className="group relative isolate flex flex-col gap-4 overflow-hidden rounded-3xl bg-night p-6 text-white sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <VentureArt motif="drone" label="" className="absolute inset-0 -z-10 size-full opacity-40 transition-transform duration-700 group-hover:scale-105" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-night via-night/80 to-transparent" />
        <div className="max-w-xl">
          <p className="eyebrow text-glow">Future ventures</p>
          <h2 className="mt-2 font-display text-[26px] font-extrabold leading-tight tracking-tight sm:text-3xl">Drones, dark factories, AI back offices — <span className="font-serif font-normal italic text-gradient">pick the futures you care about.</span></h2>
          <p className="mt-2 text-[14px] text-white/70">Concepts and roadmap ideas, explained step by step. Choose a few and we will build a page around them.</p>
        </div>
        <span className="inline-flex h-11 shrink-0 items-center gap-2 self-start rounded-full bg-white px-5 text-[14px] font-semibold text-ink transition group-hover:bg-glow sm:self-center"><Rocket className="size-4" /> Explore <ArrowRight className="size-4" /></span>
      </Link>
    </section>
  );
}
