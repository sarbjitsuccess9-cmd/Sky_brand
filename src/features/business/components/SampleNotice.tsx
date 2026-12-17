import Link from "next/link";
import { Info } from "lucide-react";

/** Strip shown on every sample storefront / product page: what this is, and that it cannot be bought. Uses store theme variables when inside a storefront. */
export function SampleBanner({ themed = false }: { themed?: boolean }) {
  return (
    <div className={themed ? "mx-auto mt-4 w-full max-w-[1560px] px-4 sm:px-6 lg:px-8" : "wrap mt-4"}>
      <div role="note" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-[#f5c451]/60 bg-[#fff8e1] px-4 py-3 text-[13px] text-[#6b4a00]">
        <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-[0.14em]"><Info className="size-4" /> Sample</span>
        <span>This is an example of a Sky-brand storefront. It is not a real business: the products cannot be bought and there are no reviews or orders.</span>
        <Link href="/start" className="font-semibold underline underline-offset-4">Build yours</Link>
      </div>
    </div>
  );
}

/** Replaces the buy box on a sample product. */
export function SampleBuyNote({ pill, themed = false }: { pill?: string; themed?: boolean }) {
  return (
    <div className="rounded-2xl border border-dashed border-[#f5c451] bg-[#fff8e1] p-4 text-[14px] text-[#6b4a00]">
      <p className="font-bold">Sample product · browse only</p>
      <p className="mt-1">Cart and checkout are switched off for sample stores. Want a storefront like this for your own products?</p>
      <Link href="/start" className={pill ? `mt-3 inline-flex h-11 items-center px-5 text-[14px] font-semibold ${pill} bg-[var(--s-accent)] text-[var(--s-on-accent)]` : themed ? "mt-3 inline-flex h-11 items-center rounded-full bg-ink px-5 text-[14px] font-semibold text-white" : "mt-3 inline-flex h-11 items-center rounded-full bg-ink px-5 text-[14px] font-semibold text-white hover:bg-brand"}>
        Start your store
      </Link>
    </div>
  );
}
