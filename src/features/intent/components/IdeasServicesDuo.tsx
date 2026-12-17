import Link from "next/link";
import { ArrowUpRight, Lightbulb, Wrench } from "lucide-react";
import { Lane } from "@/components/ui/Editorial";
import { Img } from "@/components/ui/Bits";
import type { BusinessTypeCard } from "@/features/business/queries";
import { formatInvestment } from "@/features/business/format";

/** Two editorial doors on the home page: business ideas and done-for-you services. */
export function IdeasServicesDuo({ ideas, sectors }: { ideas: BusinessTypeCard[]; sectors: number }) {
  return (
    <div>
      <Lane n="05" kicker="Ideas & services" title="Pick an idea." accent="Hire the rest." lede="Browse businesses with their real costs and paperwork, then bring in people for the parts you would rather not learn." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Link href="/ideas" className="group relative isolate flex min-h-[380px] flex-col justify-end overflow-hidden rounded-[28px] bg-night p-7 text-white sm:p-10">
          {ideas[0] && <Img src={ideas[0].image} alt="" className="absolute inset-0 -z-10 size-full opacity-60 transition duration-[1.6s] group-hover:scale-105" />}
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-night via-night/70 to-night/10" />
          <span className="mb-4 grid size-11 place-items-center rounded-2xl bg-white/15 backdrop-blur"><Lightbulb className="size-5 text-glow" /></span>
          <h3 className="mag-title">Business ideas</h3>
          <p className="mt-3 max-w-md text-[15px] text-white/75">
            {sectors > 0 ? `${sectors} sectors` : "Every sector"}, sorted by budget and style of work. {ideas[0] ? `Like ${ideas[0].name.toLowerCase()} — ${formatInvestment(ideas[0].investment_min, ideas[0].investment_max)} to begin.` : ""}
          </p>
          <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-glow">Browse ideas <ArrowUpRight className="size-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" /></span>
        </Link>
        <Link href="/services" className="group relative isolate flex min-h-[380px] flex-col justify-end overflow-hidden rounded-[28px] bg-gradient-to-br from-brand to-brand-700 p-7 text-white sm:p-10">
          <div className="grid-lines absolute inset-0 -z-10 opacity-40" />
          <div className="absolute -right-20 -top-20 -z-10 size-80 rounded-full bg-glow/30 blur-[100px]" />
          <span className="mb-4 grid size-11 place-items-center rounded-2xl bg-white/15 backdrop-blur"><Wrench className="size-5" /></span>
          <h3 className="mag-title">Done-for-you services</h3>
          <p className="mt-3 max-w-md text-[15px] text-white/80">Licences and GST, brand and website, ads and creators, funding and warehousing — with experts you can book.</p>
          <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold">Browse services <ArrowUpRight className="size-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" /></span>
        </Link>
      </div>
    </div>
  );
}
