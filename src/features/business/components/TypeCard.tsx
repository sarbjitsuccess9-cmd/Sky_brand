import Link from "next/link";
import { ArrowUpRight, Clock3, Globe2, Store, Wallet } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { cn } from "@/lib/utils";
import { formatInvestment, MODE_LABEL } from "../format";

export type TypeCardData = {
  slug: string;
  name: string;
  sector_name: string;
  tagline: string | null;
  image: string;
  mode: "online" | "offline" | "hybrid";
  investment_min: number | null;
  investment_max: number | null;
  time_to_launch: string | null;
  is_featured: number;
};

const MODE_ICON = { online: Globe2, offline: Store, hybrid: ArrowUpRight } as const;
const MODE_TONE = {
  online: "bg-brand text-white",
  offline: "bg-white text-ink",
  hybrid: "bg-glow text-ink",
} as const;

/** One business type tile — image, mode, money and time. Safe on server and client. */
export function TypeCard({ t, className, dense }: { t: TypeCardData; className?: string; dense?: boolean }) {
  const Icon = MODE_ICON[t.mode];
  return (
    <Link
      href={`/business/${t.slug}`}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-white transition duration-300 hover:-translate-y-1 hover:shadow-lift",
        className,
      )}
    >
      <div className={cn("relative overflow-hidden bg-mist", dense ? "aspect-[16/10]" : "aspect-[4/3]")}>
        <Img src={t.image} alt="" className="size-full transition duration-[1.2s] group-hover:scale-110" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/0 to-black/0" />
        <span className={cn("absolute left-3 top-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold shadow-sm", MODE_TONE[t.mode])}>
          <Icon className="size-3" /> {MODE_LABEL[t.mode]}
        </span>
        {t.is_featured === 1 && <span className="absolute right-3 top-3 rounded-full bg-gold px-2.5 py-1 text-[11px] font-bold text-ink">Popular</span>}
        <p className="absolute bottom-2.5 left-3 right-3 truncate font-mono text-[10px] uppercase tracking-[0.16em] text-white/80">{t.sector_name}</p>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-display text-[17px] font-bold leading-tight tracking-tight">{t.name}</h3>
        {!dense && t.tagline && <p className="mt-1 line-clamp-2 text-[13px] text-muted">{t.tagline}</p>}
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 text-[12px] text-muted">
          <span className="inline-flex items-center gap-1 font-semibold text-ink">
            <Wallet className="size-3.5 text-brand" /> {formatInvestment(t.investment_min, t.investment_max)}
          </span>
          {t.time_to_launch && (
            <span className="inline-flex items-center gap-1">
              <Clock3 className="size-3.5" /> {t.time_to_launch}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
