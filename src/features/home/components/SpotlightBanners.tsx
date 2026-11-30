import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import type { Banner } from "@/features/catalog/queries";

/** Two wide image banners (B2B solutions · Launch your own brand) from banners zone "spotlight". */
export function SpotlightBanners({ banners }: { banners: Banner[] }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {banners.slice(0, 2).map((b, k) => (
        <Link
          key={b.id}
          href={b.link}
          className="group relative isolate flex min-h-[230px] items-end overflow-hidden rounded-3xl bg-night p-6 text-white sm:min-h-[260px] sm:p-8"
        >
          <Img src={b.image_path} alt="" className="absolute inset-0 -z-10 size-full transition-transform duration-[1.4s] ease-out group-hover:scale-110" />
          <div className={`absolute inset-0 -z-10 ${k === 0 ? "bg-gradient-to-r from-brand-800/95 via-brand-800/60 to-transparent" : "bg-gradient-to-r from-night/95 via-night/70 to-transparent"}`} />
          <div className="max-w-sm">
            <h3 className="font-display text-[28px] font-extrabold uppercase leading-none tracking-tight sm:text-[32px]">{b.eyebrow}</h3>
            <p className="mt-2 text-[15px] font-semibold text-glow">{b.title}</p>
            {b.subtitle && <p className="mt-1 text-sm text-white/75">{b.subtitle}</p>}
            <span className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-brand px-4 text-[13px] font-semibold shadow-glow transition group-hover:gap-3 group-hover:bg-white group-hover:text-ink">
              {k === 0 ? "Request bulk quote" : "Get started"} <ArrowRight className="size-4" />
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
}
