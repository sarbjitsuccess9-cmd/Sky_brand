import Link from "next/link";
import { buildMetadata } from "@/features/seo/metadata";
import { JsonLd, breadcrumbLd } from "@/features/seo/jsonld";
import { PageHero } from "@/features/seo/components/Parts";
import { ButtonLink } from "@/components/ui/Button";
import { upcoming } from "@/features/occasions/queries";
import { fmtRange, monthName } from "@/features/occasions/calendar";
import { motifHero } from "@/features/occasions/art/motifs";

export const metadata = buildMetadata({
  title: "Festivals, national days and remembrance days: the Sky-brand calendar",
  description: "Diwali, Holi, Eid, Republic Day, Shaheedi Diwas and more: dates, stories and the day's special Sky-brand logo. Learn what each day means.",
  path: "/occasions",
  kicker: "Occasions",
});

// Public page: shared by every visitor (ISR); staff edits in /admin/occasions refresh it. Dates only (no "in 3 days" text) so it never goes stale.
export const revalidate = 600;

const CAT: Record<string, string> = { national: "National day", remembrance: "Remembrance", festival: "Festival", awareness: "Awareness day" };

export default async function OccasionsPage() {
  const list = await upcoming({ limit: 80 });
  const byMonth = new Map<string, typeof list>();
  for (const e of list) {
    const k = `${monthName(e.start)} ${e.start.slice(0, 4)}`;
    (byMonth.get(k) ?? byMonth.set(k, []).get(k)!).push(e);
  }
  return (
    <>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Occasions", path: "/occasions" }])} />
      <PageHero
        eyebrow="Occasions"
        title="Days worth celebrating,"
        accent="and days worth remembering."
        intro="Sky-brand marks India's festivals, national days and the days we remember our martyrs. Each one gets its own hand-drawn version of our logo, and a short story so the history is never forgotten."
        crumbs={[{ name: "Home", href: "/" }, { name: "Occasions" }]}
      />
      <div className="wrap py-10">
        <div className="mb-8 flex flex-wrap items-center gap-3">
          <ButtonLink href="/occasions/logos" variant="outline" arrow>See every logo</ButtonLink>
          <p className="text-[13px] text-muted">Festival dates that follow the moon are astronomical estimates for Delhi and can differ by a day in your city.</p>
        </div>
        <div className="space-y-10">
          {[...byMonth.entries()].map(([month, items]) => (
            <section key={month}>
              <h2 className="font-display text-2xl font-bold tracking-tight">{month}</h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((e) => (
                  <li key={`${e.occ.slug}-${e.start}`}>
                    <Link href={`/occasions/${e.occ.slug}`} className="group flex h-full gap-3.5 rounded-2xl border border-line bg-white p-4 transition hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-card">
                      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-mist ring-1 ring-line" aria-hidden>
                        <svg viewBox="-20 -20 40 40" className="size-9 overflow-visible" dangerouslySetInnerHTML={{ __html: motifHero(e.occ.motif, { dark: false, year: Number(e.start.slice(0, 4)) }) }} />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-mono text-[10.5px] uppercase tracking-[0.14em] text-faint">{CAT[e.occ.category] ?? "Occasion"}{e.occ.region === "global" ? " · Global" : ""}</span>
                        <span className="mt-0.5 block font-display text-[16px] font-semibold leading-snug group-hover:text-brand">{e.occ.name}</span>
                        <span className="mt-0.5 block text-[13px] text-muted">{fmtRange(e.start, e.end)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {!list.length && <p className="text-muted">No occasions are scheduled right now.</p>}
        </div>
      </div>
    </>
  );
}
