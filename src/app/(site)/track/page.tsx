import type { Metadata } from "next";
import Link from "next/link";
import { Headphones, PackageCheck, ShieldCheck, Truck } from "lucide-react";
import { TrackForm } from "@/features/shop/components/TrackForm";
import { Img } from "@/components/ui/Bits";
import { media } from "@/lib/media";

export const metadata: Metadata = { title: "Track your order" };

export default async function TrackPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  return (
    <div className="pb-16">
      <section className="wrap pt-4 sm:pt-6">
        <div className="relative overflow-hidden rounded-3xl bg-night text-white">
          <Img src={media.hero.warehouse} alt="" className="absolute inset-0 size-full animate-pan opacity-40" loading="eager" />
          <div className="absolute inset-0 bg-gradient-to-r from-night via-night/85 to-night/30" />
          <div className="relative p-6 sm:p-12">
            <p className="eyebrow text-glow">Live tracking</p>
            <h1 className="mt-2 max-w-2xl font-display text-4xl font-extrabold leading-[1] tracking-[-0.035em] sm:text-6xl">
              Where&apos;s my <span className="font-serif font-normal italic text-gradient">order?</span>
            </h1>
            <p className="mt-3 max-w-lg text-[15px] text-white/70">Enter your order number and the email or phone you checked out with. No account needed.</p>
            <div className="mt-6 flex flex-wrap gap-2 text-[12px]">
              {[[Truck, "48 cities same-day"], [PackageCheck, "Tracked end to end"], [ShieldCheck, "Verified sellers"]].map(([I, t]) => {
                const Icon = I as typeof Truck;
                return <span key={t as string} className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5"><Icon className="size-3.5" />{t as string}</span>;
              })}
            </div>
          </div>
        </div>
      </section>
      <section className="wrap -mt-6 sm:-mt-10">
        <div className="relative mx-auto max-w-4xl">
          <TrackForm initialCode={code} />
          <p className="mt-6 flex items-center justify-center gap-2 text-center text-[13px] text-muted">
            <Headphones className="size-4" /> Signed in? Your orders are in <Link href="/account" className="font-semibold text-brand">My orders</Link>. Stuck? <Link href="/support#contact" className="font-semibold text-brand">Talk to us</Link>.
          </p>
        </div>
      </section>
    </div>
  );
}
