import Link from "next/link";
import { buildMetadata } from "@/features/seo/metadata";
import { PageHero } from "@/features/seo/components/Parts";
import { OccasionWordmark } from "@/components/layout/OccasionWordmark";
import { MOTIFS, MOTIF_KEYS } from "@/features/occasions/art/motifs";

export const metadata = buildMetadata({ title: "Every Sky-brand occasion logo", description: "The Sky-brand wordmark dressed for each Indian and global occasion.", path: "/occasions/logos", noindex: true, kicker: "Occasions" });
export const revalidate = 86400;

const TONE = { festive: "Festive", calm: "Calm", solemn: "Solemn · no motion" } as const;

/** Static gallery of every logo variant (no database): handy for staff, partners and QA. */
export default function LogosGallery() {
  return (
    <>
      <PageHero eyebrow="Occasions" title="Every logo," accent="in light and dark." intro="Each occasion dresses the same readable wordmark in its own colours and hand-drawn details." crumbs={[{ name: "Home", href: "/" }, { name: "Occasions", href: "/occasions" }, { name: "Logos" }]} />
      <div className="wrap py-10">
        <p className="mb-5 text-[13px] text-muted">Add <code className="rounded bg-mist px-1">?occasion=&lt;key&gt;</code> to any page to preview a logo on the live site.</p>
        <ul className="grid gap-4 md:grid-cols-2">
          {MOTIF_KEYS.map((k) => {
            const m = MOTIFS[k];
            return (
              <li key={k} className="overflow-hidden rounded-3xl border border-line bg-white">
                <div className="grid grid-cols-2">
                  <div className="grid place-items-center px-4 py-9"><OccasionWordmark motif={k} year={new Date().getFullYear() + 1} className="whitespace-nowrap text-[52px] sm:text-[52px]" /></div>
                  <div className="grid place-items-center bg-night px-4 py-9"><OccasionWordmark motif={k} dark year={new Date().getFullYear() + 1} className="whitespace-nowrap text-[52px] sm:text-[52px]" /></div>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-[13px]">
                  <span className="font-semibold">{m.label}</span>
                  <span className="text-muted">{TONE[m.tone]} · <Link href={`/?occasion=${k}`} className="text-brand hover:underline">preview</Link></span>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
