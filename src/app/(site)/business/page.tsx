import type { Metadata } from "next";
import { buildMetadata, isFilteredListing } from "@/features/seo/metadata";
import Link from "next/link";
import { ArrowRight, Compass, FileCheck2, Rocket } from "lucide-react";
import { listBusinessTypes, listSectors } from "@/features/business/queries";
import { BusinessDirectory } from "@/features/business/components/BusinessDirectory";
import { Img } from "@/components/ui/Bits";
import { CountUp, Marquee } from "@/components/motion/Motion";

type Props = { searchParams: Promise<{ q?: string; sector?: string; mode?: string }> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const filtered = isFilteredListing((await searchParams) as Record<string, string>);
  return buildMetadata({ title: "Every business you can start in India: 300+ types", description: "Browse 300+ business types, online, offline and both, with the licences, investment, launch steps and a ready storefront for each. Find the one that fits your budget.", path: "/business", kicker: "Business types", noindex: filtered });
}

// /business — the directory of every business a person can start (sky_business_types).
export default async function BusinessDirectoryPage({ searchParams }: Props) {
  const [sp, sectors, types] = await Promise.all([searchParams, listSectors(), listBusinessTypes()]);
  const online = types.filter((t) => t.mode === "online").length;
  const offline = types.filter((t) => t.mode === "offline").length;
  const mosaic = sectors.slice(0, 9);

  return (
    <>
      <section className="relative isolate overflow-hidden bg-night text-white">
        <div className="grid-lines-dark absolute inset-0 -z-10 opacity-40" />
        <div className="absolute -left-40 top-0 -z-10 size-[520px] rounded-full bg-brand/40 blur-[140px]" />
        <div className="wrap grid items-center gap-10 py-10 sm:py-14 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <p className="eyebrow text-glow">Business directory · {types.length} playbooks</p>
            <h1 className="mt-3 font-display text-4xl font-extrabold leading-[0.95] tracking-[-0.035em] sm:text-6xl">
              Every business you can imagine — <span className="font-serif font-normal italic text-gradient">and how to start it.</span>
            </h1>
            <p className="mt-4 max-w-xl text-[16px] text-white/70">
              From a kirana with WhatsApp orders to a server-building company, a GST practice or an export house. Pick one and see the licences,
              money, time and storefront it needs — then launch it with the Business Engine.
            </p>
            <div className="mt-7 grid max-w-lg grid-cols-3 gap-3">
              {[
                [types.length, "business types"],
                [online, "fully online"],
                [offline, "on-ground"],
              ].map(([n, l]) => (
                <div key={String(l)} className="glass rounded-2xl p-4">
                  <CountUp to={Number(n)} className="font-display text-3xl font-extrabold" />
                  <p className="text-[12px] text-white/60">{l}</p>
                </div>
              ))}
            </div>
            <div className="mt-7 flex flex-wrap gap-3">
              <a href="#directory" className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-ink transition hover:bg-glow">
                <Compass className="size-4" /> Explore businesses
              </a>
              <Link href="/start" className="inline-flex h-12 items-center gap-2 rounded-full border border-white/25 px-6 text-[15px] font-semibold transition hover:border-white">
                I have my own idea <ArrowRight className="size-4" />
              </Link>
              <Link href="/ideas" className="inline-flex h-12 items-center gap-2 rounded-full px-3 text-[15px] font-semibold text-white/80 transition hover:text-white">
                Browse by budget <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            {mosaic.map((s, i) => (
              <Link
                key={s.slug}
                href={`/business/sector/${s.slug}`}
                className={`group relative overflow-hidden rounded-2xl ${i === 0 ? "col-span-2 row-span-2 aspect-square" : "aspect-square"}`}
              >
                <Img src={s.image} alt="" className="absolute inset-0 size-full animate-pan transition duration-700 group-hover:scale-110" loading={i < 3 ? "eager" : "lazy"} />
                <span className="absolute inset-0 bg-gradient-to-t from-black/75 to-transparent" />
                <span className="absolute inset-x-2.5 bottom-2.5 text-[12px] font-semibold leading-tight sm:text-[14px]">{s.name}</span>
              </Link>
            ))}
          </div>
        </div>
        <div className="border-t border-white/10 py-3">
          <Marquee speed={60}>
            {types.slice(0, 40).map((t) => (
              <Link key={t.slug} href={`/business/${t.slug}`} className="mx-5 whitespace-nowrap text-[13px] font-semibold uppercase tracking-[0.18em] text-white/55 transition hover:text-glow">
                {t.name}
              </Link>
            ))}
          </Marquee>
        </div>
      </section>

      <section className="wrap grid gap-3 py-6 sm:grid-cols-3">
        {[
          [Compass, "1 · Choose", "Search or browse 36 sectors. Online, offline or both."],
          [FileCheck2, "2 · See what it takes", "Licences, investment, launch steps and revenue models."],
          [Rocket, "3 · Launch it", "“Start this business” opens the Business Engine with it pre-filled."],
        ].map(([Icon, title, body]) => {
          const I = Icon as typeof Compass;
          return (
            <div key={String(title)} className="flex items-start gap-3 rounded-2xl border border-line bg-white p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand">
                <I className="size-5" />
              </span>
              <span>
                <span className="block font-semibold">{title as string}</span>
                <span className="text-[13px] text-muted">{body as string}</span>
              </span>
            </div>
          );
        })}
      </section>

      <section id="directory" className="wrap scroll-mt-24 pb-16">
        {types.length ? (
          <BusinessDirectory
            sectors={sectors.map((s) => ({ slug: s.slug, name: s.name, tagline: s.tagline, image: s.image, type_count: s.type_count }))}
            types={types}
            initial={{ q: sp.q, sector: sp.sector, mode: sp.mode }}
          />
        ) : (
          <div className="rounded-3xl border border-dashed border-line p-10 text-center">
            <p className="font-display text-2xl font-bold">The directory is being set up.</p>
            <p className="mt-2 text-muted">Run <code>npm run db:migrate</code> to load the business types.</p>
          </div>
        )}
      </section>
    </>
  );
}
