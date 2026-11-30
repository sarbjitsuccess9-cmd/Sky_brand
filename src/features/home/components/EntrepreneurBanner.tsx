import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { media } from "@/lib/media";

/** "Become an Entrepreneur" image banner + "Work with us" card (reference layout). */
export function EntrepreneurBanner() {
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <Link href="/start" className="group relative isolate flex min-h-[340px] overflow-hidden rounded-3xl bg-night text-white">
        <Img src={media.banner.entrepreneur} alt="" className="absolute inset-0 -z-10 size-full transition-transform duration-[1.6s] ease-out group-hover:scale-105" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-night via-night/85 to-night/10" />
        <div className="flex flex-1 flex-col justify-center p-7 sm:p-10">
          <p className="eyebrow text-glow">Entrepreneur plan</p>
          <h2 className="mt-2 font-display text-3xl font-extrabold leading-[1.04] tracking-tight sm:text-[42px]">
            Become an Entrepreneur
          </h2>
          <p className="mt-2 max-w-md text-[15px] text-white/75">
            Join our Entrepreneur Plan and turn the idea you keep postponing into a business with your name on the door.
          </p>
          <ul className="mt-5 grid max-w-lg gap-2 text-[14px] sm:grid-cols-2">
            {["Start your own business", "Get products at special rates", "Earn through affiliate marketing", "Training & support included"].map((t) => (
              <li key={t} className="flex items-center gap-2"><CheckCircle2 className="size-4.5 shrink-0 text-glow" /> {t}</li>
            ))}
          </ul>
          <span className="group/btn mt-7 inline-flex h-11 w-fit items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold shadow-glow transition group-hover:bg-brand-600">
            Know more <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </span>
        </div>
        <div className="absolute right-8 top-1/2 hidden -translate-y-1/2 text-right xl:block">
          {["IDEAS", "PEOPLE", "PRODUCTS", "SUPPORT", "SUCCESS"].map((w, k) => (
            <p
              key={w}
              className="font-display text-[34px] font-extrabold leading-[0.95] tracking-tight text-white/90 transition-all duration-500 group-hover:translate-x-[-6px]"
              style={{ transitionDelay: `${k * 50}ms`, opacity: 1 - k * 0.12 }}
            >
              {w}
            </p>
          ))}
          <p className="mt-2 font-serif text-2xl italic text-glow">All in one place</p>
        </div>
      </Link>

      <Link href="/partner" className="group relative flex min-h-[300px] flex-col overflow-hidden rounded-3xl bg-gradient-to-br from-brand-50 via-white to-brand-100 p-6 ring-1 ring-brand/10 transition-all duration-500 hover:-translate-y-1 hover:shadow-lift">
        <p className="eyebrow text-brand">Partners</p>
        <h3 className="mt-1 font-display text-[28px] font-extrabold leading-tight tracking-tight">Work with us</h3>
        <p className="mt-1 max-w-[260px] text-sm text-muted">Collaborate, distribute or start your own brand on our rails.</p>
        <div className="relative mt-4 flex-1 overflow-hidden rounded-2xl">
          <Img src={media.banner.handshake} alt="" className="absolute inset-0 size-full transition-transform duration-700 group-hover:scale-110" />
        </div>
        <span className="absolute bottom-9 left-9 inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white shadow-lift transition group-hover:bg-brand">
          Partner with us <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
        </span>
      </Link>
    </div>
  );
}
