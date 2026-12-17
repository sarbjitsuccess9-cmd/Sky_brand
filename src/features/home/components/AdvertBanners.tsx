import Link from "next/link";
import { LazyVideo } from "@/components/ui/LazyVideo";
import { ArrowRight, Play } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { media } from "@/lib/media";
import type { Banner } from "@/features/catalog/queries";

const VIDEO_FOR: Record<string, { src: string; poster: string } | undefined> = {
  "Education & Training": media.video.education,
};

/** Education · Global network · Affiliate banners (zone "advert"), with video where we have one. */
export function AdvertBanners({ banners }: { banners: Banner[] }) {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {banners.map((b, k) => {
        const video = b.eyebrow ? VIDEO_FOR[b.eyebrow] : undefined;
        return (
          <Link
            key={b.id}
            href={b.link}
            className={`group relative isolate flex min-h-[280px] flex-col justify-end overflow-hidden rounded-3xl bg-night p-6 text-white sm:p-8 ${k === 0 ? "lg:row-span-1" : ""}`}
          >
            {video ? (
              <LazyVideo className="absolute inset-0 -z-10 size-full object-cover transition-transform duration-[1.4s] group-hover:scale-105" src={video.src} poster={video.poster} />
            ) : (
              <Img src={b.image_path} alt="" className="absolute inset-0 -z-10 size-full transition-transform duration-[1.4s] group-hover:scale-110" />
            )}
            <div className="absolute inset-0 -z-10 bg-gradient-to-t from-night via-night/60 to-night/10" />
            {video && (
              <span className="absolute right-5 top-5 grid size-12 place-items-center rounded-full bg-white/15 backdrop-blur transition group-hover:scale-110 group-hover:bg-brand">
                <Play className="size-5 fill-white" />
              </span>
            )}
            <p className="font-display text-[26px] font-extrabold leading-tight tracking-tight">{b.eyebrow}</p>
            <p className="mt-1 text-[15px] font-semibold text-glow">{b.title}</p>
            {b.subtitle && <p className="mt-1 max-w-sm text-[13.5px] text-white/70">{b.subtitle}</p>}
            <span className="mt-5 inline-flex h-10 w-fit items-center gap-2 rounded-full bg-brand px-4 text-[13px] font-semibold transition-all group-hover:gap-3 group-hover:bg-white group-hover:text-ink">
              {k === 0 ? "Explore courses" : k === 1 ? "Join network" : "Start earning"} <ArrowRight className="size-4" />
            </span>
          </Link>
        );
      })}
    </div>
  );
}
