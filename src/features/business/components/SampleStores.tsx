import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { listSampleStores } from "../samples";

/** "See what a store looks like": the labelled Sample storefronts. Renders nothing when the admin switch is off or no samples exist. */
export async function SampleStoresStrip({ sector, title = "See what a Sky store looks like", limit = 6, className = "" }: { sector?: string; title?: string; limit?: number; className?: string }) {
  const stores = await listSampleStores({ sector, limit });
  if (!stores.length) return null;
  return (
    <section className={`wrap py-12 ${className}`} aria-labelledby="sample-stores-h">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-brand">Sample storefronts</p>
          <h2 id="sample-stores-h" className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">{title}</h2>
          <p className="mt-2 max-w-2xl text-[14px] text-muted">Examples only: they are not real businesses and nothing in them can be bought. Browse one to see the layout, product pages and sections your own store would get.</p>
        </div>
        <Link href="/start" className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[14px] font-semibold text-white transition hover:bg-brand">Build mine <ArrowRight className="size-4" /></Link>
      </div>
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stores.map((s) => (
          <Link key={s.slug} href={`/store/${s.slug}`} className="group overflow-hidden rounded-3xl border border-line bg-white shadow-card transition hover:-translate-y-0.5 hover:shadow-lift">
            <div className="relative aspect-[16/10] overflow-hidden bg-mist">
              <Img src={s.heroImage} alt="" className="size-full object-cover transition duration-500 group-hover:scale-105" />
              <span className="absolute left-3 top-3 rounded-full bg-[#fff8e1] px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#6b4a00] shadow">Sample</span>
            </div>
            <div className="flex items-center gap-3 p-4">
              {s.logo && <Img src={s.logo} alt="" className="size-11 shrink-0 rounded-xl" />}
              <div className="min-w-0">
                <p className="truncate font-display text-[17px] font-bold">{s.name}</p>
                <p className="truncate text-[12.5px] text-muted">{[s.city, s.state].filter(Boolean).join(", ")} · {s.products} sample products</p>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
