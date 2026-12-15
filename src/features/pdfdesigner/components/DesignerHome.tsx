import Link from "next/link";
import { FileText, Palette } from "lucide-react";
import { basePath, type PdOwner } from "../owner";
import { countTemplates, getBrand, getLimits, listStarters, listTemplates } from "../queries";
import { LOGO_SLOTS } from "../types";
import { DesignCard } from "./DesignCard";
import { NewDesign } from "./NewDesign";

/** The "My designs" screen, shared by /engine/pdf and /seller/pdf. */
export async function DesignerHome({ owner }: { owner: PdOwner }) {
  const base = basePath(owner);
  const [designs, starters, brand, limits, used] = await Promise.all([listTemplates(owner), listStarters(true), getBrand(owner), getLimits(owner.tier), countTemplates(owner)]);
  const logosSet = LOGO_SLOTS.filter((s) => brand.logos[s.key]).length;
  const detailsSet = [brand.company, brand.address, brand.phone, brand.email].filter(Boolean).length;
  return (
    <div className="space-y-6">
      <div className="grid gap-3 md:grid-cols-[1fr_auto]">
        <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-white p-4">
          <span className="flex size-11 items-center justify-center rounded-xl bg-brand/10 text-brand"><Palette className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-semibold">Brand kit {logosSet + (detailsSet ? 1 : 0) > 0 ? "" : "— start here"}</p>
            <p className="text-[13px] text-muted">
              {logosSet} of {LOGO_SLOTS.length} logos · {detailsSet} of 4 business details. Set them once — every design fills itself in.
            </p>
          </div>
          <Link href={`${base}/brand`} data-testid="open-brand" className="inline-flex h-10 items-center rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink">Open brand kit</Link>
        </div>
        <div className="flex flex-col items-start justify-center gap-1 md:items-end">
          <NewDesign starters={starters.map((s) => ({ id: s.id, title: s.title, category: s.category, description: s.description, kind: s.kind, doc: safe(s.doc) }))} brand={brand} limits={limits} used={used} uploadsEnabled />
          <p className="text-[12px] text-muted">{used} of {limits.max_templates} designs used · plan: {limits.label}</p>
        </div>
      </div>

      {designs.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line bg-white p-10 text-center">
          <FileText className="mx-auto size-10 text-faint" />
          <h2 className="mt-3 font-display text-xl font-bold tracking-tight">Your first branded PDF is minutes away</h2>
          <p className="mx-auto mt-1 max-w-md text-[14px] text-muted">Pick a catalogue, price list, certificate or flyer, or upload a PDF you already have and put your logo and details on it.</p>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4" data-testid="design-list">
          {designs.map((d) => (
            <DesignCard key={d.id} d={{ id: d.id, title: d.title, kind: d.kind, page_count: d.page_count, thumb: d.thumb, updated_at: d.updated_at }} base={base} />
          ))}
        </ul>
      )}
    </div>
  );
}

function safe(s: string): unknown {
  try { return JSON.parse(s); } catch { return null; }
}
