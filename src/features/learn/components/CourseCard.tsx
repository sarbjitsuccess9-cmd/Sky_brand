import Link from "next/link";
import { Award, BookOpen, Check, Clock, Play, Star } from "lucide-react";
import { Avatar, Img } from "@/components/ui/Bits";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { learnMedia } from "../media";
import { BADGE_CLASS, accessBadge } from "../access-label";
import type { Course } from "../queries";

export type CourseCardData = Pick<
  Course,
  "slug" | "title" | "level" | "price" | "compare_price" | "outcomes" | "cover" | "lessons" | "minutes" | "instructor_name" | "instructor_photo" | "category" | "learners" | "kind" | "access" | "min_plan" | "members_roles" | "rating_avg" | "rating_count"
>;

export const formatMinutes = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60 ? `${m % 60}m` : ""}`.trim() : `${m} min`);

export function AccessPill({ c, className }: { c: CourseCardData; className?: string }) {
  const b = accessBadge(c);
  return <span className={cn("rounded-full px-2.5 py-1 text-[12px] font-bold tabular-nums shadow-card", BADGE_CLASS[b.tone], className)}>{b.label}</span>;
}

/** Course tile for /learn, related courses and the /you page. Plain component: works in server and client trees. */
export function CourseCard({ c, className }: { c: CourseCardData; className?: string }) {
  return (
    <Link
      href={`/learn/${c.slug}`}
      className={cn("group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white transition-all duration-500 hover:-translate-y-1 hover:shadow-lift", className)}
    >
      <span className="relative block aspect-[16/10] overflow-hidden bg-mist">
        <Img src={c.cover || learnMedia.fallbackCover} alt="" className="size-full transition-transform duration-700 group-hover:scale-110" />
        <span className="absolute inset-0 bg-gradient-to-t from-night/75 via-night/10 to-transparent" />
        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-night/55 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
          {c.kind === "degree" && <Award className="size-3 text-gold" />} {c.kind === "degree" ? "Degree" : c.category}
        </span>
        <AccessPill c={c} className="absolute right-3 top-3" />
        <span className="absolute left-1/2 top-1/2 grid size-12 -translate-x-1/2 -translate-y-1/2 scale-50 place-items-center rounded-full bg-white/90 text-brand opacity-0 shadow-lift transition-all duration-500 group-hover:scale-100 group-hover:opacity-100">
          <Play className="size-5 fill-current" />
        </span>
        <span className="absolute inset-x-3 bottom-3 flex flex-wrap gap-1.5 text-[11px] font-semibold text-white">
          <span className="rounded-full bg-white/15 px-2 py-0.5 capitalize backdrop-blur">{c.level}</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 backdrop-blur">
            <BookOpen className="size-3" /> {c.lessons} {c.kind === "degree" ? "courses" : "lessons"}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 backdrop-blur">
            <Clock className="size-3" /> {formatMinutes(c.minutes)}
          </span>
        </span>
      </span>
      <span className="flex flex-1 flex-col p-4">
        <span className="font-display text-[17px] font-bold leading-snug tracking-[-0.01em] text-ink">{c.title}</span>
        {c.rating_count > 0 && (
          <span className="mt-1 inline-flex items-center gap-1 text-[12px] text-muted"><Star className="size-3.5 fill-gold text-gold" /> <b className="text-ink">{c.rating_avg.toFixed(1)}</b> ({c.rating_count})</span>
        )}
        {c.outcomes.length > 0 && (
          <span className="mb-4 mt-2.5 space-y-1.5">
            {c.outcomes.slice(0, 3).map((o) => (
              <span key={o} className="flex gap-1.5 text-[12.5px] leading-snug text-muted">
                <Check className="mt-0.5 size-3.5 shrink-0 text-ok" /> <span className="line-clamp-1">{o}</span>
              </span>
            ))}
          </span>
        )}
        <span className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-3">
          <span className="flex min-w-0 items-center gap-2">
            <Avatar name={c.instructor_name ?? "Sky Academy"} src={c.instructor_photo} size={26} />
            <span className="truncate text-[12px] font-medium text-muted">{c.instructor_name ?? "Sky Academy"}</span>
          </span>
          <span className="flex shrink-0 items-baseline gap-1.5">
            {c.compare_price && <span className="text-[12px] text-faint line-through tabular-nums">{formatINR(c.compare_price)}</span>}
            <span className={cn("font-display text-[15px] font-bold tabular-nums", c.access === "free" && c.price <= 0 ? "text-ok" : "text-ink")}>{accessBadge(c).label}</span>
          </span>
        </span>
      </span>
    </Link>
  );
}
