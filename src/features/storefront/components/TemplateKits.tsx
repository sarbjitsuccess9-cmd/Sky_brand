import Link from "next/link";
import { Activity, ArrowRight, BadgeCheck, Boxes, Check, Clock3, Cpu, Factory, FileText, Gauge, HeartPulse, MapPin, Phone, Pill, Server, ShieldCheck, Sparkles, Stethoscope, Truck, UtensilsCrossed } from "lucide-react";
import { cn } from "@/lib/utils";
import { discountPercent, formatINR, toNumber } from "@/lib/format";
import { LAYOUT_COPY } from "../theme";
import { bookWord } from "@/features/models/components/OffersSection";
import { EnquiryForm } from "./EnquiryForm";
import { StoreAddButton } from "./StoreAddButton";
import { StoreChat } from "./StoreChat";
import type { StoreData } from "./StoreSections";
import type { StorefrontSection } from "../types";

// Layouts for the Ledger, Forge, Saffron, Counsel, Cloudline and Apothecary templates.
// Picked by theme.hero / theme.layout / theme.enquiry (website_templates.config) from StoreSections.

const wrap = "mx-auto w-full max-w-[1560px] px-4 sm:px-6 lg:px-8";
export const KIT_HEROES = new Set(["catalogue", "industrial", "menu", "services", "tech", "pharmacy"]);

function Cta({ d, secondary }: { d: StoreData; secondary?: { href: string; label: string; icon?: React.ReactNode } }) {
  const t = d.store.theme;
  return (
    <div className="mt-8 flex flex-wrap gap-3">
      <a href="#shop" className={cn("group inline-flex h-12 items-center gap-2 bg-[var(--s-accent)] px-6 text-[15px] font-semibold text-[var(--s-on-accent)] transition hover:brightness-110", t.pill)}>
        {bookWord(d, LAYOUT_COPY[t.layout ?? "grid"].cta)} <ArrowRight className="size-4 transition group-hover:translate-x-1" />
      </a>
      {secondary && (
        <a href={secondary.href} className={cn("inline-flex h-12 items-center gap-2 border border-current/25 px-6 text-[15px] font-semibold transition hover:border-current", t.pill)}>
          {secondary.icon} {secondary.label}
        </a>
      )}
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="font-display text-3xl font-extrabold tracking-tight">{value}</p>
      <p className="text-[12px] uppercase tracking-[0.14em] opacity-60">{label}</p>
    </div>
  );
}

/* ── HEROES ───────────────────────────────────────────────────────────────────────────── */
export function KitHero({ d }: { d: StoreData }) {
  const { store, stats } = d;
  const t = store.theme;
  const s = store.settings;
  const b = store.business;
  const place = [b.city, b.state].filter(Boolean).join(", ") || "India";
  const img = (cls: string) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={s.heroImage} alt="" className={cn("size-full animate-pan object-cover", cls)} />
  );

  if (t.hero === "menu") {
    // Saffron — food photo full-bleed, centred serif title, opening hours chip
    return (
      <section className="relative isolate flex min-h-[72vh] items-center overflow-hidden text-white">
        <div className="absolute inset-0 -z-20">{img("")}</div>
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-black/70 via-black/45 to-[var(--s-bg)]" />
        <div className={cn(wrap, "py-24 text-center")}>
          <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-1.5 text-[13px] backdrop-blur">
            <Clock3 className="size-4" /> Open today · 11 am – 11 pm
          </span>
          <p className="mt-6 font-serif text-2xl italic text-[var(--s-accent)] brightness-150">{s.tagline || "made fresh, every day."}</p>
          <h1 className="mx-auto mt-2 max-w-4xl font-serif text-5xl leading-[0.95] sm:text-7xl lg:text-8xl">{s.headline}</h1>
          <p className="mx-auto mt-5 max-w-xl text-[17px] text-white/80">{s.intro}</p>
          <div className="flex justify-center">
            <Cta d={d} secondary={{ href: "#contact", label: "Reserve a table", icon: <UtensilsCrossed className="size-4" /> }} />
          </div>
          <p className="mt-8 flex items-center justify-center gap-2 text-[13px] text-white/70">
            <MapPin className="size-4" /> {place} · Dine-in · Takeaway · Delivery
          </p>
        </div>
      </section>
    );
  }

  if (t.hero === "tech") {
    // Cloudline — dark console look, uptime ticker, server visual
    return (
      <section className="relative isolate overflow-hidden">
        <div className="grid-lines-dark absolute inset-0 -z-10 opacity-60" />
        <div className="absolute -right-40 top-0 -z-10 size-[620px] rounded-full bg-[var(--s-accent)] opacity-20 blur-[160px]" />
        <div className={cn(wrap, "grid items-center gap-10 py-16 lg:grid-cols-[1.1fr_1fr] lg:py-24")}>
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--s-line)] px-3 py-1 font-mono text-[12px] text-[var(--s-accent)]">
              <span className="size-2 animate-pulse rounded-full bg-emerald-400" /> All systems operational · 99.98% uptime
            </span>
            <h1 className={cn("mt-5 text-5xl leading-[0.95] sm:text-6xl lg:text-7xl", t.headingClass)}>{s.headline}</h1>
            <p className="mt-5 max-w-xl text-[17px] text-[var(--s-muted)]">{s.intro}</p>
            <Cta d={d} secondary={{ href: "#contact", label: "Talk to an engineer", icon: <Cpu className="size-4" /> }} />
            <div className="mt-10 grid max-w-md grid-cols-3 gap-6">
              <Stat value="24×7" label="support" />
              <Stat value="<60s" label="deploys" />
              <Stat value={String(stats.products || "∞")} label="plans" />
            </div>
          </div>
          <div className={cn("relative overflow-hidden border border-[var(--s-line)] bg-[var(--s-soft)] p-2 shadow-[0_40px_120px_-40px_var(--s-accent)]", t.card)}>
            <div className={cn("relative aspect-[4/3] overflow-hidden", t.card)}>{img("opacity-80")}</div>
            <div className="grid grid-cols-3 gap-2 p-3 font-mono text-[12px]">
              {[
                [Server, "Nodes", "48 online"],
                [Gauge, "Latency", "12 ms"],
                [Activity, "Load", "23%"],
              ].map(([Icon, k, v]) => {
                const I = Icon as typeof Server;
                return (
                  <div key={String(k)} className="rounded-lg border border-[var(--s-line)] p-2">
                    <I className="size-4 text-[var(--s-accent)]" />
                    <p className="mt-1 text-[var(--s-muted)]">{k as string}</p>
                    <p className="font-semibold">{v as string}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (t.hero === "industrial") {
    // Forge — huge uppercase type, orange rule, capability counters
    return (
      <section className="relative isolate overflow-hidden">
        <div className="absolute inset-0 -z-20">{img("opacity-40 grayscale")}</div>
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[var(--s-bg)] via-[color-mix(in_srgb,var(--s-bg)_80%,transparent)] to-transparent" />
        <div className={cn(wrap, "py-20 lg:py-28")}>
          <p className="flex items-center gap-3 font-mono text-[12px] uppercase tracking-[0.3em] text-[var(--s-accent)]">
            <span className="h-px w-10 bg-[var(--s-accent)]" /> {s.tagline || "engineered to spec."}
          </p>
          <h1 className="mt-5 max-w-5xl font-display text-5xl font-extrabold uppercase leading-[0.9] tracking-[-0.03em] sm:text-7xl lg:text-8xl">{s.headline}</h1>
          <p className="mt-6 max-w-xl text-[17px] text-[var(--s-muted)]">{s.intro}</p>
          <Cta d={d} secondary={{ href: "#contact", label: "Request a quote", icon: <FileText className="size-4" /> }} />
          <div className="mt-14 grid max-w-3xl grid-cols-2 gap-px overflow-hidden border border-[var(--s-line)] bg-[var(--s-line)] sm:grid-cols-4">
            {[
              [Factory, "In-house", "production"],
              [ShieldCheck, "ISO-ready", "quality checks"],
              [Boxes, "OEM", "private label"],
              [Truck, "Pan-India", "dispatch"],
            ].map(([Icon, v, l]) => {
              const I = Icon as typeof Factory;
              return (
                <div key={String(v)} className="bg-[var(--s-bg)] p-4">
                  <I className="size-5 text-[var(--s-accent)]" />
                  <p className="mt-2 font-display text-lg font-bold uppercase">{v as string}</p>
                  <p className="text-[12px] text-[var(--s-muted)]">{l as string}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  if (t.hero === "services") {
    // Counsel — calm split, booking card overlapping the photo
    return (
      <section className="relative overflow-hidden">
        <div className="absolute -left-40 -top-40 size-[560px] rounded-full bg-[var(--s-accent)] opacity-10 blur-[120px]" />
        <div className={cn(wrap, "relative grid items-center gap-10 py-14 lg:grid-cols-[1fr_1.05fr] lg:py-20")}>
          <div>
            <span className={cn("inline-flex items-center gap-2 bg-[var(--s-soft)] px-3 py-1.5 text-[13px] font-semibold text-[var(--s-accent)]", t.pill)}>
              <BadgeCheck className="size-4" /> Verified professional · {place}
            </span>
            <h1 className={cn("mt-5 text-5xl leading-[0.98] sm:text-6xl", t.headingClass)}>{s.headline}</h1>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-[var(--s-muted)]">{s.intro}</p>
            <Cta d={d} secondary={{ href: "#contact", label: "Book a consultation", icon: <Clock3 className="size-4" /> }} />
            <ul className="mt-8 grid max-w-md gap-2 sm:grid-cols-2">
              {["Fixed, upfront pricing", "Same-week appointments", "Online or in person", "Documents handled for you"].map((x) => (
                <li key={x} className="flex items-center gap-2 text-[14px]">
                  <Check className="size-4 text-[var(--s-accent)]" /> {x}
                </li>
              ))}
            </ul>
          </div>
          <div className="relative">
            <div className={cn("aspect-[5/4] overflow-hidden", t.card)}>{img("")}</div>
            <div className={cn("absolute -bottom-6 left-6 right-6 flex items-center gap-4 bg-[var(--s-bg)] p-4 shadow-[0_30px_60px_-30px_rgb(0_0_0/0.4)] sm:left-auto sm:w-80", t.card)}>
              <span className="grid size-12 place-items-center rounded-full bg-[var(--s-accent)] text-lg font-bold text-[var(--s-on-accent)]">{b.owner.slice(0, 1)}</span>
              <div className="min-w-0">
                <p className="truncate font-semibold">{b.owner}</p>
                <p className="text-[13px] text-[var(--s-muted)]">{stats.rating ? `★ ${stats.rating.toFixed(1)} · ` : ""}Next slot: tomorrow</p>
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (t.hero === "pharmacy") {
    // Apothecary — trust badges, prescription CTA, clean split
    return (
      <section className="relative overflow-hidden bg-[var(--s-soft)]">
        <div className={cn(wrap, "grid items-center gap-10 py-14 lg:grid-cols-[1.05fr_1fr] lg:py-20")}>
          <div>
            <div className="flex flex-wrap gap-2 text-[12px] font-semibold">
              {[
                [ShieldCheck, "Licensed pharmacy"],
                [Stethoscope, "Registered pharmacist"],
                [Truck, "Delivery in hours"],
              ].map(([Icon, l]) => {
                const I = Icon as typeof ShieldCheck;
                return (
                  <span key={String(l)} className={cn("inline-flex items-center gap-1.5 bg-[var(--s-bg)] px-3 py-1.5", t.pill)}>
                    <I className="size-3.5 text-[var(--s-accent)]" /> {l as string}
                  </span>
                );
              })}
            </div>
            <h1 className={cn("mt-5 text-5xl leading-[0.98] sm:text-6xl", t.headingClass)}>{s.headline}</h1>
            <p className="mt-5 max-w-xl text-[17px] text-[var(--s-muted)]">{s.intro}</p>
            <Cta d={d} secondary={{ href: "#contact", label: "Upload prescription details", icon: <Pill className="size-4" /> }} />
          </div>
          <div className="relative">
            <div className={cn("aspect-square overflow-hidden", t.card)}>{img("")}</div>
            <div className={cn("absolute -left-4 top-8 flex items-center gap-3 bg-[var(--s-bg)] p-3 pr-5 shadow-lift", t.card)}>
              <HeartPulse className="size-8 text-[var(--s-accent)]" />
              <span>
                <span className="block text-[14px] font-semibold">Genuine medicines</span>
                <span className="text-[12px] text-[var(--s-muted)]">Sourced from authorised distributors</span>
              </span>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // catalogue — Ledger: trade header with search-like bar and quick facts
  return (
    <section className={cn(wrap, "pt-8")}>
      <div className={cn("grid overflow-hidden border border-[var(--s-line)] bg-[var(--s-bg)] lg:grid-cols-[1.3fr_1fr]", t.card)}>
        <div className="p-8 sm:p-12">
          <p className="font-mono text-[12px] uppercase tracking-[0.24em] text-[var(--s-accent)]">Trade catalogue · {new Date().getFullYear()}</p>
          <h1 className={cn("mt-4 text-4xl leading-[1] sm:text-6xl", t.headingClass)}>{s.headline}</h1>
          <p className="mt-4 max-w-xl text-[16px] text-[var(--s-muted)]">{s.intro}</p>
          <Cta d={d} secondary={{ href: "#contact", label: "Request bulk quote", icon: <FileText className="size-4" /> }} />
          <div className="mt-10 grid grid-cols-3 gap-4 border-t border-[var(--s-line)] pt-6">
            <Stat value={String(stats.products)} label="SKUs" />
            <Stat value="GST" label="invoices" />
            <Stat value={place.split(",")[0]!} label="dispatch hub" />
          </div>
        </div>
        <div className="relative min-h-72">{img("absolute inset-0")}</div>
      </div>
    </section>
  );
}

/* ── PRODUCT LAYOUTS ──────────────────────────────────────────────────────────────────── */
export function KitProducts({ d, section }: { d: StoreData; section: StorefrontSection }) {
  const t = d.store.theme;
  const layout = t.layout ?? "grid";
  const base = `/store/${d.store.slug}`;
  const heading = (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--s-accent)]">
          {d.products.length} {layout === "menu" ? "dishes" : layout === "plans" ? "plans" : layout === "services" ? "services" : "items"}
        </p>
        <h2 className={cn("text-3xl leading-[1.02] sm:text-5xl", t.headingClass, t.hero === "industrial" && "uppercase")}>{section.title || LAYOUT_COPY[layout].nav}</h2>
      </div>
      {layout === "table" && <span className="text-[13px] text-[var(--s-muted)]">Prices exclusive of GST · tiered pricing on request</span>}
    </div>
  );

  if (!d.products.length) return null;

  if (layout === "menu") {
    const groups = new Map<string, typeof d.products>();
    for (const p of d.products) {
      const k = p.category_name ?? "Signatures";
      groups.set(k, [...(groups.get(k) ?? []), p]);
    }
    return (
      <section id="shop" className={cn(wrap, "scroll-mt-24 py-16")}>
        {heading}
        <div className="grid gap-x-12 gap-y-10 lg:grid-cols-2">
          {[...groups.entries()].map(([g, items]) => (
            <div key={g}>
              <h3 className="mb-4 border-b-2 border-[var(--s-accent)] pb-2 font-serif text-2xl italic">{g}</h3>
              <ul className="space-y-5">
                {items.map((p) => (
                  <li key={p.id} className="flex gap-4">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.image_path} alt="" loading="lazy" className="size-20 shrink-0 rounded-full object-cover" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <Link href={`${base}/p/${p.id}`} className="truncate font-serif text-xl">{p.name}</Link>
                        <span className="flex-1 border-b border-dotted border-[var(--s-line)]" />
                        <span className="font-semibold">{formatINR(p.price)}</span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[14px] text-[var(--s-muted)]">{p.headline ?? p.pack_name}</p>
                      <StoreAddButton p={p} pill={t.pill} className="mt-2 h-8 px-3 text-[12px]" />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (layout === "plans") {
    const plans = d.products.slice(0, 8);
    const hot = Math.min(1, plans.length - 1);
    return (
      <section id="shop" className={cn(wrap, "scroll-mt-24 py-16")}>
        {heading}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {plans.map((p, i) => {
            const features = String(p.tags ?? "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 5);
            return (
              <div key={p.id} className={cn("relative flex flex-col border p-6", t.card, i === hot ? "border-[var(--s-accent)] bg-[var(--s-soft)] shadow-[0_30px_80px_-40px_var(--s-accent)]" : "border-[var(--s-line)]")}>
                {i === hot && <span className={cn("absolute -top-3 left-6 bg-[var(--s-accent)] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--s-on-accent)]", t.pill)}>Most popular</span>}
                <Link href={`${base}/p/${p.id}`} className="font-display text-xl font-bold">{p.name}</Link>
                <p className="mt-1 line-clamp-2 min-h-10 text-[13px] text-[var(--s-muted)]">{p.headline ?? p.pack_name}</p>
                <p className="mt-5 font-display text-4xl font-extrabold">
                  {formatINR(p.price)}
                  <span className="text-[14px] font-medium text-[var(--s-muted)]"> /{p.pack_name?.toLowerCase().includes("year") ? "yr" : "mo"}</span>
                </p>
                <ul className="mt-5 flex-1 space-y-2 text-[14px]">
                  {(features.length ? features : ["Free setup & migration", "Daily backups", "24×7 support"]).map((f) => (
                    <li key={f} className="flex items-start gap-2 capitalize">
                      <Check className="mt-0.5 size-4 shrink-0 text-[var(--s-accent)]" /> {f}
                    </li>
                  ))}
                </ul>
                <StoreAddButton p={p} pill={t.pill} label="Choose plan" className="mt-6 h-11 w-full" />
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  if (layout === "services") {
    return (
      <section id="shop" className={cn(wrap, "scroll-mt-24 py-16")}>
        {heading}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {d.products.map((p) => (
            <article key={p.id} className={cn("group flex gap-4 border border-[var(--s-line)] p-4 transition hover:border-[var(--s-accent)]", t.card)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.image_path} alt="" loading="lazy" className={cn("size-24 shrink-0 object-cover", t.card)} />
              <div className="flex min-w-0 flex-1 flex-col">
                <Link href={`${base}/p/${p.id}`} className="font-semibold leading-snug">{p.name}</Link>
                <p className="mt-1 line-clamp-2 text-[13px] text-[var(--s-muted)]">{p.headline ?? p.pack_name ?? "Fixed price · documents handled"}</p>
                <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                  <span className="font-display text-lg font-bold">{formatINR(p.price)}</span>
                  <a href="#contact" className={cn("inline-flex h-9 items-center gap-1.5 border border-[var(--s-accent)] px-3 text-[13px] font-semibold text-[var(--s-accent)] transition hover:bg-[var(--s-accent)] hover:text-[var(--s-on-accent)]", t.pill)}>
                    Book <ArrowRight className="size-3.5" />
                  </a>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    );
  }

  // table — Ledger / Forge: catalogue rows with MOQ, tier price and stock
  return (
    <section id="shop" className={cn(wrap, "scroll-mt-24 py-16")}>
      {heading}
      <div className={cn("overflow-x-auto border border-[var(--s-line)]", t.card)}>
        <table className="w-full min-w-[720px] text-left text-[14px]">
          <thead className="bg-[var(--s-soft)] text-[11px] uppercase tracking-[0.16em] text-[var(--s-muted)]">
            <tr>
              <th className="p-4">Product</th>
              <th className="p-4">Pack / MOQ</th>
              <th className="p-4">Price</th>
              <th className="p-4">10+ units</th>
              <th className="p-4">Stock</th>
              <th className="p-4" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--s-line)]">
            {d.products.map((p) => {
              const price = toNumber(p.price);
              const off = discountPercent(p.price, p.reg_price);
              const stock = toNumber(p.stock);
              return (
                <tr key={p.id} className="transition hover:bg-[var(--s-soft)]">
                  <td className="p-4">
                    <Link href={`${base}/p/${p.id}`} className="flex items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.image_path} alt="" loading="lazy" className="size-12 shrink-0 rounded-md object-cover" />
                      <span>
                        <span className="block font-semibold">{p.name}</span>
                        <span className="text-[12px] text-[var(--s-muted)]">{p.category_name ?? "General"}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="p-4 text-[var(--s-muted)]">{p.pack_name || "1 unit"}</td>
                  <td className="p-4 font-semibold">
                    {formatINR(price)} {off > 0 && <span className="ml-1 text-[12px] font-normal text-emerald-500">−{off}%</span>}
                  </td>
                  <td className="p-4 font-semibold text-[var(--s-accent)]">{formatINR(Math.round(price * 0.92))}</td>
                  <td className="p-4">{stock > 0 ? <span className="text-emerald-500">{stock > 50 ? "In stock" : `${stock} left`}</span> : <span className="text-[var(--s-muted)]">On order</span>}</td>
                  <td className="p-4 text-right">
                    <StoreAddButton p={p} pill={t.pill} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ── CONTACT WITH ENQUIRY FORM ────────────────────────────────────────────────────────── */
export function KitContact({ d, section }: { d: StoreData; section: StorefrontSection }) {
  const t = d.store.theme;
  const c = d.store.settings.contact;
  const titles: Record<string, string> = { quote: "Get a bulk quote", table: "Book your table", booking: "Book an appointment", demo: "Talk to our team", prescription: "Order with a prescription" };
  return (
    <section id="contact" className={cn(wrap, "grid scroll-mt-24 gap-10 py-16 lg:grid-cols-[0.9fr_1.1fr]")}>
      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--s-accent)]">{section.title || "Contact"}</p>
        <h2 className={cn("text-3xl leading-[1.02] sm:text-5xl", t.headingClass, t.hero === "industrial" && "uppercase")}>{titles[t.enquiry ?? "quote"]}</h2>
        <p className="mt-4 max-w-md text-[16px] text-[var(--s-muted)]">Send the details and {d.store.business.name} gets back to you — usually within a few hours.</p>
        <div className="mt-8 space-y-3 text-[15px]">
          {c.phone && (
            <a href={`tel:${c.phone.replace(/\s/g, "")}`} className="flex items-center gap-3 font-semibold">
              <Phone className="size-5 text-[var(--s-accent)]" /> {c.phone}
            </a>
          )}
          {c.address && (
            <p className="flex items-start gap-3">
              <MapPin className="mt-0.5 size-5 shrink-0 text-[var(--s-accent)]" /> {c.address}
            </p>
          )}
          <StoreChat ownerId={d.store.ownerId} name={d.store.business.name} showUrgent={d.store.urgentOk} />
          <p className="flex items-center gap-3 text-[var(--s-muted)]">
            <Sparkles className="size-5 text-[var(--s-accent)]" /> Verified on Sky Brand
          </p>
        </div>
      </div>
      <EnquiryForm slug={d.store.slug} kind={t.enquiry ?? "quote"} card={t.card} pill={t.pill} />
    </section>
  );
}
