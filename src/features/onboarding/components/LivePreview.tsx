"use client";

import { motion } from "motion/react";
import { CalendarCheck, MapPin, Menu, ShoppingBag, Star } from "lucide-react";
import { formatINR, slugify } from "@/lib/format";
import { cn } from "@/lib/utils";
import { themeFor } from "@/features/storefront/theme";
import { useWizard } from "./WizardProvider";
import { COUNTRIES, PLATFORMS, modelsFor, pickTemplate } from "../data";
import { MODEL_BY_KEY, type ModelKey } from "@/features/models/models";
import { moduleImage } from "../images";
import { logoDataUri } from "../logo";

const TEMPLATE_NAMES: Record<string, string> = {
  aurora: "Aurora", midnight: "Midnight", atelier: "Atelier", verde: "Verde", volt: "Volt", bazaar: "Bazaar",
  ledger: "Ledger", forge: "Forge", saffron: "Saffron", counsel: "Counsel", cloudline: "Cloudline", apothecary: "Apothecary",
  mono: "Mono", editorial: "Editorial", luxe: "Luxe Noir", swiss: "Swiss Grid", pastel: "Soft Pastel", brutal: "Brutalist",
  nordic: "Nordic Air", gallery: "Gallery", kraft: "Handmade", neon: "Neon Future",
};

/** A mini storefront that redraws as the founder answers — so they see their business appear. */
export function LivePreview({ categoryName }: { categoryName?: string | null }) {
  const { draft } = useWizard();
  const tpl = pickTemplate(draft.typeKey, draft.typeCategory, draft.platforms, categoryName ?? draft.newCategory);
  const t = themeFor(tpl);
  const brand = draft.brandName || "Your brand";
  const logo = draft.logoUrl ?? (draft.logoKind === "generated" || !draft.logoKind ? logoDataUri(brand, draft.logoStyle) : null);
  const hero = draft.productImage ?? moduleImage(draft.typeKey, draft.typeCategory);
  const headline = draft.description.trim().split(/[.!?\n]/)[0]?.slice(0, 70) || draft.ideaName || (draft.typeName ? `${draft.typeName}, done beautifully.` : "Your idea, live on the internet.");
  const country = COUNTRIES.find((c) => c.code === draft.country);
  const place = [draft.city, draft.state || country?.name].filter(Boolean).join(", ");
  const slug = slugify(brand) || "your-brand";
  // Booking-style businesses see routes / rooms / slots, not a cart.
  const lead = draft.platforms.length ? (modelsFor(draft.platforms).primary as ModelKey) : "shop";
  const booking = lead !== "shop" && lead !== "portfolio";
  const first: Record<string, [string, string]> = { route: ["Your first route", "Next departure"], stay: ["Your first room", "Next room"], slots: ["Your first service", "Next service"], tickets: ["Your first event", "Next event"], quotes: ["Your first service line", "Next line"], listings: ["Your first listing", "Next listing"], portfolio: ["Your first project", "Next project"] };
  const [slotA, slotB] = first[lead] ?? ["Your first product", "Coming soon"];
  const heroCta = lead === "portfolio" ? "See my work" : booking ? MODEL_BY_KEY[lead].cta : "Shop now";

  return (
    <div className="overflow-hidden rounded-[26px] border border-line bg-white shadow-lift">
      {/* browser chrome */}
      <div className="flex items-center gap-2 border-b border-line bg-mist px-4 py-2.5">
        <span className="flex gap-1.5">
          <i className="size-2.5 rounded-full bg-[#ff5f57]" />
          <i className="size-2.5 rounded-full bg-[#febc2e]" />
          <i className="size-2.5 rounded-full bg-[#28c840]" />
        </span>
        <span className="mx-auto truncate rounded-full bg-white px-3 py-1 font-mono text-[11px] text-muted ring-1 ring-line">skybrand.in/store/{slug}</span>
        <span className="rounded-full bg-ok/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ok">Live preview</span>
      </div>

      <div style={t.vars as React.CSSProperties} className={cn("bg-[var(--s-bg)] text-[var(--s-ink)]", t.fontClass)}>
        {draft.platforms.length > 0 && (
          <div className="bg-[var(--s-accent)] py-1 text-center text-[10px] font-semibold text-[var(--s-on-accent)]">
            {booking ? "Book online · confirmed by the business" : lead === "portfolio" ? "Open to new work" : draft.platforms.every((p) => ["b2b", "manufacturing", "import_export"].includes(p)) ? "Wholesale enquiries welcome · GST invoice" : "Free delivery over ₹999 · Easy returns"}
          </div>
        )}
        <div className="flex items-center gap-2.5 px-4 py-3">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <motion.img key={logo} initial={{ scale: 0.6 }} animate={{ scale: 1 }} src={logo} alt="" className="size-8 rounded-lg object-cover" />
          ) : (
            <span className="size-8 rounded-lg bg-[var(--s-soft)]" />
          )}
          <motion.span key={brand} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className={cn("truncate text-[15px]", t.headingClass)}>
            {brand}
          </motion.span>
          <span className="ml-auto flex items-center gap-3 text-[var(--s-muted)]">
            {booking ? <CalendarCheck className="size-4" /> : <ShoppingBag className="size-4" />}
            <Menu className="size-4" />
          </span>
        </div>

        <div className={cn("relative mx-3 overflow-hidden", t.card)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <motion.img key={hero} initial={{ opacity: 0, scale: 1.08 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6 }} src={hero} alt="" className="aspect-[16/11] w-full object-cover" />
          <div className={cn("absolute inset-0", t.dark ? "bg-gradient-to-t from-black/85 via-black/30 to-transparent" : "bg-gradient-to-t from-black/70 via-black/10 to-transparent")} />
          <div className="absolute inset-x-0 bottom-0 p-4 text-white">
            {place && (
              <p className="mb-1 flex items-center gap-1 text-[10px] uppercase tracking-[0.18em] text-white/75">
                <MapPin className="size-3" /> {place}
              </p>
            )}
            <p className={cn("text-[20px] leading-[1.05]", t.headingClass)}>{headline}</p>
            <span className={cn("mt-2.5 inline-block bg-[var(--s-accent)] px-3 py-1.5 text-[11px] font-semibold text-[var(--s-on-accent)]", t.pill)}>{heroCta}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 p-3">
          {[0, 1].map((i) => (
            <div key={i} className={cn("overflow-hidden border border-[var(--s-line)] bg-[var(--s-soft)]", t.card)}>
              {i === 0 && draft.productImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={draft.productImage} alt="" className="aspect-square w-full object-cover" />
              ) : (
                <div className="grid aspect-square place-items-center text-[10px] text-[var(--s-muted)]">{i === 0 ? (booking || lead === "portfolio" ? "Your photo" : "Your product photo") : lead === "shop" ? "Next product" : slotB}</div>
              )}
              <div className="p-2">
                <p className="truncate text-[11px] font-semibold">{i === 0 ? draft.productName || slotA : "Coming soon"}</p>
                <div className="mt-0.5 flex items-center justify-between">
                  <span className="text-[12px] font-bold">{i === 0 && draft.productPrice ? formatINR(draft.productPrice) : booking ? "from ₹ —" : "₹ —"}</span>
                  <span className="flex items-center gap-0.5 text-[10px] text-[var(--s-muted)]"><Star className="size-2.5 fill-current" /> new</span>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5 px-3 pb-4">
          {draft.platforms.map((p) => (
            <span key={p} className={cn("border border-[var(--s-line)] px-2 py-0.5 text-[10px]", t.pill)}>
              {PLATFORMS.find((x) => x.key === p)?.label}
            </span>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-line bg-white px-4 py-2.5 text-[12px]">
        <span className="text-muted">Design picked for you</span>
        <span className="font-semibold">{TEMPLATE_NAMES[tpl] ?? tpl} · change it after launch</span>
      </div>
    </div>
  );
}
