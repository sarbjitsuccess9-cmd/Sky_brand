import Link from "next/link";
import { ArrowRight, ArrowUpRight, BadgeCheck, Code2, FileText, Globe2, GraduationCap, Landmark, Megaphone, MessageSquare, Package, Palette, Receipt, Scale, Sparkles, Store, Truck, Users, Wallet } from "lucide-react";
import { buildMetadata } from "@/features/seo/metadata";
import { JsonLd, breadcrumbLd, itemListLd } from "@/features/seo/jsonld";
import { Kicker, Lane, Masthead } from "@/components/ui/Editorial";
import { SERVICE_GROUPS, type ServiceIcon } from "@/features/intent/services";
import { expertCounts, listCatalogServices } from "@/features/intent/queries";
import { Img } from "@/components/ui/Bits";
import { EXPERT_TYPES } from "@/features/experts/types";

export const metadata = buildMetadata({
  title: "Business services — registration, GST, branding, ads, funding and more",
  description: "Everything Sky Brand can do for your business: licences and GST, trademark, store and website, ads and creators, funding, books, warehousing and expert sessions. Book an expert or let us build it for you.",
  path: "/services",
  kicker: "Services",
});

const ICONS: Record<ServiceIcon, React.ComponentType<{ className?: string }>> = {
  scale: Scale, receipt: Receipt, badge: BadgeCheck, store: Store, palette: Palette, code: Code2, megaphone: Megaphone, users: Users,
  wallet: Wallet, landmark: Landmark, truck: Truck, globe: Globe2, graduation: GraduationCap, message: MessageSquare, sparkles: Sparkles, package: Package, file: FileText,
};

// /services — what Sky does for you, by job-to-be-done. Static + ISR (expert counts are the only live number).
export default async function ServicesPage() {
  const [counts, catalog] = await Promise.all([expertCounts(), listCatalogServices()]);
  const experts = Object.values(counts).reduce((a, b) => a + b, 0);
  return (
    <>
      <JsonLd data={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "Services", path: "/services" }]), itemListLd("Sky Brand services", SERVICE_GROUPS.flatMap((g) => g.items).map((i) => ({ name: i.title, path: i.href.split("#")[0] }))), ...(catalog.length ? [itemListLd("Sky Brand service catalogue", catalog.map((c) => ({ name: c.name, path: `/services/${c.slug}` })))] : [])]} />
      <Masthead
        kicker={experts ? `${experts} experts · ${SERVICE_GROUPS.length} kinds of help` : `${SERVICE_GROUPS.length} kinds of help`}
        title="Hand the hard parts to"
        accent="people who do them daily."
        lede="Pick what you need — a licence, a store, a campaign, a loan — and talk to the person who will do it. You see every step; staff confirm scope and price before any work starts."
        actions={
          <>
            <Link href="/experts" className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-ink transition hover:bg-glow">Find an expert <ArrowRight className="size-4" /></Link>
            <Link href="/enquire" className="inline-flex h-12 items-center rounded-full border border-white/25 px-6 text-[15px] font-semibold transition hover:border-white">Not sure? Ask us</Link>
          </>
        }
      />

      <nav aria-label="Service groups" className="sticky top-[60px] z-30 border-b border-line bg-white/90 backdrop-blur-xl lg:top-[116px]">
        <ul className="wrap no-scrollbar flex gap-2 overflow-x-auto py-3">
          {SERVICE_GROUPS.map((g) => (
            <li key={g.id} className="shrink-0">
              <a href={`#${g.id}`} className="inline-flex h-9 items-center rounded-full bg-mist px-4 text-[13px] font-semibold text-ink/80 transition hover:bg-brand hover:text-white">{g.title}</a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="wrap mag-flow py-14 sm:py-20">
        {SERVICE_GROUPS.map((g, i) => (
          <section key={g.id} id={g.id} className="scroll-mt-40">
            <Lane n={String(i + 1).padStart(2, "0")} kicker="Services" title={g.title} accent={g.accent} lede={g.lede} />
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
              {g.items.map((s) => {
                const I = ICONS[s.icon];
                const n = s.expert ? counts[s.expert] : 0;
                return (
                  <li key={s.title}>
                    <Link href={s.href} className="group flex h-full flex-col rounded-2xl border border-line bg-white p-5 transition duration-300 hover:-translate-y-1 hover:border-brand/30 hover:shadow-lift">
                      <span className="flex items-center justify-between">
                        <span className="grid size-11 place-items-center rounded-xl bg-brand-50 text-brand"><I className="size-5" /></span>
                        <ArrowUpRight className="size-4 text-faint transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand" />
                      </span>
                      <span className="mt-5 font-display text-[18px] font-bold leading-tight tracking-tight">{s.title}</span>
                      <span className="mt-2 text-[14px] leading-relaxed text-muted">{s.body}</span>
                      <span className="mt-auto flex flex-wrap gap-1.5 pt-4 text-[11px] font-semibold">
                        {s.tag && <span className="rounded-full bg-mist px-2.5 py-1 text-muted">{s.tag}</span>}
                        {n > 0 && <span className="rounded-full bg-ok/10 px-2.5 py-1 text-ok">{n} {n === 1 ? "expert" : "experts"} listed</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

        {catalog.length > 0 && (
          <section id="catalogue" className="scroll-mt-40">
            <Lane n={String(SERVICE_GROUPS.length + 1).padStart(2, "0")} kicker="The full list" title="Every service," accent="in plain words." lede="What you get, who it suits and how long it usually takes. Price is confirmed by our team after they review your request." />
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {catalog.map((c) => (
                <li key={c.slug} className="flex flex-col overflow-hidden rounded-2xl border border-line bg-white">
                  <span className="relative block aspect-[16/8] overflow-hidden bg-mist"><Img src={c.image} alt="" className="size-full" /><span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-ink">{c.category}</span></span>
                  <div className="flex flex-1 flex-col p-5">
                    <h3 className="font-display text-[18px] font-bold leading-tight tracking-tight"><Link href={`/services/${c.slug}`} className="hover:text-brand">{c.name}</Link></h3>
                    <p className="mt-2 text-[14px] leading-relaxed text-muted">{c.summary}</p>
                    {c.deliverables.length > 0 && (
                      <ul className="mt-3 space-y-1.5 text-[13px]">
                        {c.deliverables.slice(0, 4).map((d) => <li key={d} className="flex gap-2"><BadgeCheck className="mt-0.5 size-4 shrink-0 text-brand" /> {d}</li>)}
                      </ul>
                    )}
                    <p className="mt-auto pt-4 text-[12px] text-muted">{[c.who_for && `For: ${c.who_for}`, c.timeline].filter(Boolean).join(" · ")}</p>
                    <Link href={c.cta_href} className="mt-3 inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-brand px-5 text-[14px] font-semibold text-white transition hover:bg-brand-600">{c.cta_label} <ArrowRight className="size-4" /></Link>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="rounded-[28px] bg-night p-7 text-white sm:p-12">
          <Kicker dark>Looking for someone specific?</Kicker>
          <h2 className="mag-title mt-4 max-w-2xl text-white">Browse experts <span className="mag-accent-grad">by what they do.</span></h2>
          <ul className="mt-8 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {EXPERT_TYPES.map((t) => (
              <li key={t.key}>
                <Link href={`/experts?type=${t.key}`} className="group flex h-full items-start justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.05] p-4 transition hover:border-white/30 hover:bg-white/10">
                  <span>
                    <span className="block font-display text-[16px] font-bold">{t.label}</span>
                    <span className="mt-1 block text-[13px] leading-snug text-white/60">{t.blurb}</span>
                  </span>
                  <ArrowUpRight className="mt-1 size-4 shrink-0 text-white/40 transition group-hover:text-glow" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

// Public page: built once and shared (ISR), refreshed every 10 minutes. No cookies()/headers().
export const revalidate = 600;
