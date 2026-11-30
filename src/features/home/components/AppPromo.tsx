import { Bell, CheckCircle2, Home, LayoutGrid, ShoppingBag, Smartphone, Sparkles, User } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { media } from "@/lib/media";
import { formatINR } from "@/lib/format";
import type { ProductCardData } from "@/features/catalog/queries";

/** "Sky Brand in your pocket" — CSS phone mockups showing the shop and the Business Engine. */
export function AppPromo({ products }: { products: ProductCardData[] }) {
  return (
    <section className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-brand-50 via-white to-mist ring-1 ring-line">
      <div className="grid-lines-dark absolute inset-0 -z-10 opacity-70 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
      <div className="grid items-center gap-10 p-7 sm:p-10 lg:grid-cols-[1fr_1.1fr] lg:p-14">
        <div>
          <p className="eyebrow text-brand">Sky Brand app</p>
          <h2 className="mt-2 font-display text-4xl font-extrabold leading-[1.02] tracking-tight sm:text-5xl">
            Your shop and your business, <span className="font-serif font-normal italic text-brand">in your pocket.</span>
          </h2>
          <p className="mt-3 max-w-md text-[15px] text-muted">
            Order in two taps, track every parcel, and run your storefront — new orders, stock and chats with your advisor — from the same app.
          </p>
          <ul className="mt-5 grid gap-2 text-[14px] sm:grid-cols-2">
            {["Order alerts as they happen", "One-tap reorder & UPI", "Your Engine on the go", "Works offline-first"].map((t) => (
              <li key={t} className="flex items-center gap-2"><CheckCircle2 className="size-4 text-brand" /> {t}</li>
            ))}
          </ul>
          <div className="mt-7 flex flex-wrap gap-3">
            {[
              ["Get it on", "Google Play"],
              ["Download on the", "App Store"],
            ].map(([a, b]) => (
              <span key={b} className="inline-flex h-12 items-center gap-3 rounded-xl bg-ink px-4 text-white transition hover:-translate-y-0.5 hover:shadow-lift">
                <Smartphone className="size-6" />
                <span className="leading-tight">
                  <span className="block text-[10px] text-white/60">{a}</span>
                  <span className="block text-[15px] font-semibold">{b}</span>
                </span>
              </span>
            ))}
            <span className="self-center rounded-full bg-gold/20 px-3 py-1 text-[12px] font-semibold text-[#8a5a00]">Launching soon</span>
          </div>
        </div>

        <div className="relative mx-auto flex h-[520px] w-full max-w-[520px] items-center justify-center">
          <div className="absolute size-[380px] rounded-full bg-brand/20 blur-[90px]" />
          {/* Back phone — Engine */}
          <div className="absolute left-0 top-8 hidden w-[230px] rotate-[-8deg] rounded-[38px] bg-ink p-2.5 shadow-lift sm:block">
            <div className="overflow-hidden rounded-[30px] bg-night text-white">
              <div className="flex items-center justify-between px-4 pb-2 pt-4 text-[10px]">
                <span className="font-semibold">Halo Decor · Engine</span>
                <Bell className="size-3.5" />
              </div>
              <div className="px-4">
                <p className="text-[10px] text-white/50">Revenue · 30 days</p>
                <p className="font-display text-2xl font-bold">₹4.8L</p>
                <svg viewBox="0 0 200 60" className="mt-2 h-14 w-full">
                  <defs>
                    <linearGradient id="app-spark" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0" stopColor="#22d3ee" stopOpacity=".5" />
                      <stop offset="1" stopColor="#22d3ee" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path d="M0 50 L25 42 L50 46 L75 30 L100 34 L125 20 L150 26 L175 10 L200 14 L200 60 L0 60Z" fill="url(#app-spark)" />
                  <path d="M0 50 L25 42 L50 46 L75 30 L100 34 L125 20 L150 26 L175 10 L200 14" stroke="#22d3ee" strokeWidth="2.5" fill="none" />
                </svg>
              </div>
              <div className="space-y-2 p-4">
                {["#SKY-2690 · Rhea K.", "#SKY-2689 · Arjun M.", "#SKY-2688 · Priya M."].map((o, k) => (
                  <div key={o} className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2 text-[10px]">
                    <span>{o}</span>
                    <span className={k ? "text-ok" : "text-gold"}>{k ? "Shipped" : "New"}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          {/* Front phone — Shop */}
          <div className="relative w-[250px] rotate-[4deg] rounded-[42px] bg-ink p-2.5 shadow-lift transition-transform duration-700 hover:rotate-0 sm:ml-36">
            <div className="absolute left-1/2 top-4 z-10 h-5 w-20 -translate-x-1/2 rounded-full bg-ink" />
            <div className="overflow-hidden rounded-[34px] bg-white">
              <div className="flex items-center justify-between px-4 pb-2 pt-10">
                <span className="font-display text-[13px] font-extrabold">SKY BRAND</span>
                <span className="rounded-full bg-ink px-2 py-0.5 text-[9px] font-bold text-white">US · YOU</span>
              </div>
              <div className="mx-3 overflow-hidden rounded-2xl">
                <Img src={media.hero.shopping} alt="" className="h-24 w-full" />
              </div>
              <div className="grid grid-cols-2 gap-2 p-3">
                {products.slice(0, 4).map((p) => (
                  <div key={p.id} className="overflow-hidden rounded-xl border border-line">
                    <Img src={p.image_path} alt="" className="aspect-square w-full" />
                    <div className="p-1.5">
                      <p className="truncate text-[9px] font-semibold">{p.name}</p>
                      <p className="text-[10px] font-bold">{formatINR(p.price)}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-5 border-t border-line px-2 pb-4 pt-2 text-muted">
                {[Home, LayoutGrid, Sparkles, ShoppingBag, User].map((I, k) => (
                  <span key={k} className="grid place-items-center">
                    {k === 2 ? (
                      <span className="-mt-5 grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand to-glow text-white shadow-glow"><I className="size-4" /></span>
                    ) : (
                      <I className={`size-4 ${k === 0 ? "text-brand" : ""}`} />
                    )}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
