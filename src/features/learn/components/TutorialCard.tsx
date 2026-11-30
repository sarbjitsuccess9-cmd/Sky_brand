import Link from "next/link";
import { Clock, PlayCircle } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { media } from "@/lib/media";
import type { Tutorial } from "../queries";

export function TutorialCard({ t, dark }: { t: Tutorial; dark?: boolean }) {
  return (
    <Link
      href={`/learn/${t.slug}`}
      className={`group flex h-full flex-col overflow-hidden rounded-2xl transition-all duration-500 hover:-translate-y-1 ${dark ? "bg-white/[0.04] ring-1 ring-white/10 hover:ring-white/25" : "border border-line bg-white hover:shadow-lift"}`}
    >
      <span className="relative block aspect-[16/10] overflow-hidden bg-mist">
        <Img src={t.thumbnail || media.banner.education} alt="" className="size-full transition-transform duration-700 group-hover:scale-110" />
        <span className="absolute inset-0 bg-gradient-to-t from-night/60 to-transparent" />
        {t.video_url && <PlayCircle className="absolute right-3 top-3 size-8 text-white drop-shadow transition-transform group-hover:scale-110" />}
        <span className="absolute bottom-3 left-3 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-ink">{t.level}</span>
      </span>
      <span className="flex flex-1 flex-col p-4">
        <span className={`eyebrow ${dark ? "text-glow" : "text-brand"}`}>{t.category}</span>
        <span className={`mt-1.5 font-display text-[17px] font-bold leading-snug ${dark ? "text-white" : "text-ink"}`}>{t.title}</span>
        {t.summary && <span className={`mt-1 line-clamp-2 text-[13px] ${dark ? "text-white/60" : "text-muted"}`}>{t.summary}</span>}
        <span className={`mt-auto flex items-center gap-1 pt-3 text-[12px] ${dark ? "text-white/50" : "text-faint"}`}>
          <Clock className="size-3.5" /> {t.duration_min} min
        </span>
      </span>
    </Link>
  );
}
