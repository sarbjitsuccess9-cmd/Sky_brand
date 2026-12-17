import { Building2, Globe2, LayoutGrid, Users } from "lucide-react";
import { CountUp } from "@/components/motion/Motion";
import { Img } from "@/components/ui/Bits";
import { media } from "@/lib/media";

type Stats = { customers: number; partners: number; categories: number; countries: number; businessTypes: number; liveStores: number; liveProducts: number };

function short(n: number): { to: number; suffix: string } {
  if (n >= 1_000_000) return { to: Math.round(n / 1_000_000), suffix: "M+" };
  if (n >= 10_000) return { to: Math.round(n / 1000), suffix: "K+" };
  return { to: n, suffix: "+" };
}

export function StatsBand({ stats }: { stats: Stats }) {
  // Real counts from the database. Customer / partner / country figures appear only if an admin entered them in Settings.
  const items = [
    { icon: LayoutGrid, label: "Business types", ...short(stats.businessTypes) },
    { icon: LayoutGrid, label: "Product categories", ...short(stats.categories) },
    { icon: Building2, label: "Live storefronts", ...short(stats.liveStores) },
    { icon: Users, label: "Products on Sky", ...short(stats.liveProducts) },
    { icon: Users, label: "Happy customers", ...short(stats.customers) },
    { icon: Building2, label: "Business partners", ...short(stats.partners) },
    { icon: Globe2, label: "Countries served", ...short(stats.countries) },
  ].filter((i) => i.to > 0).slice(0, 4);
  if (items.length < 2) return null;
  return (
    <section className="relative isolate overflow-hidden rounded-3xl bg-night text-white">
      <Img src={media.hero.globe} alt="" className="absolute inset-y-0 right-0 -z-10 h-full w-full object-cover opacity-70 sm:w-3/5 [mask-image:linear-gradient(to_right,transparent,black_45%)]" />
      <div className="absolute -left-20 -top-24 -z-10 size-80 rounded-full bg-brand/30 blur-[100px]" />
      <div className="grid-lines absolute inset-0 -z-10 opacity-40" />
      <div className="grid grid-cols-2 lg:grid-cols-[1.1fr_repeat(4,1fr)]">
        <div className="col-span-2 p-6 sm:p-9 lg:col-span-1">
          <p className="eyebrow text-glow">One sky · worldwide</p>
          <p className="mt-2 font-display text-[28px] font-extrabold leading-[1.05] tracking-tight">
            A smarter world for a <span className="font-serif font-normal italic text-gradient">brighter tomorrow.</span>
          </p>
          <p className="mt-2 text-sm text-white/60">{stats.businessTypes > 0 ? `${stats.businessTypes} business types ready to launch today.` : "Ready to launch today."}</p>
        </div>
        {items.map(({ icon: Icon, label, to, suffix }) => (
          <div key={label} className="group flex flex-col gap-3 border-t border-white/10 p-5 sm:flex-row sm:items-center sm:gap-4 sm:p-9 lg:border-l lg:border-t-0 [&:nth-child(odd)]:border-l">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/15 transition duration-500 group-hover:bg-brand group-hover:shadow-glow sm:size-12">
              <Icon className="size-6 text-glow group-hover:text-white" />
            </span>
            <span>
              <CountUp to={to} suffix={suffix} className="block font-display text-3xl font-extrabold tracking-tight sm:text-4xl" />
              <span className="text-[13px] text-white/65">{label}</span>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
