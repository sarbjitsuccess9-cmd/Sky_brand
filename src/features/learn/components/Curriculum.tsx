import Link from "next/link";
import { CheckCircle2, ChevronDown, Lock, PlayCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Lesson } from "../queries";

/** Accordion of lessons on the course page. Preview lessons (or all, once enrolled) link into the player. */
export function Curriculum({ slug, lessons, access, done }: { slug: string; lessons: Lesson[]; access: boolean; done: number[] }) {
  const total = lessons.reduce((n, l) => n + l.duration_min, 0);
  return (
    <div>
      <p className="mb-3 text-[13px] text-muted">
        {lessons.length} lessons · {total} min · {lessons.filter((l) => l.is_preview).length} free preview
      </p>
      <ol className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
        {lessons.map((l, k) => {
          const open = access || l.is_preview;
          const isDone = done.includes(l.id);
          return (
            <li key={l.id}>
              <details className="group" open={k === 0}>
                <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 transition-colors hover:bg-mist/60 [&::-webkit-details-marker]:hidden">
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-full font-mono text-[12px] font-bold",
                      isDone ? "bg-ok text-white" : open ? "bg-brand-50 text-brand" : "bg-mist text-faint",
                    )}
                  >
                    {isDone ? <CheckCircle2 className="size-4" /> : String(k + 1).padStart(2, "0")}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-snug text-ink">{l.title}</span>
                    {l.summary && <span className="block truncate text-[12.5px] text-muted">{l.summary}</span>}
                  </span>
                  {l.kind !== "video" && <span className="hidden rounded-full bg-violet/10 px-2 py-0.5 text-[11px] font-bold capitalize text-violet sm:inline">{l.kind}</span>}
                  {l.require_full_watch && <span className="hidden rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand md:inline">Full watch</span>}
                  {l.drip_days > 0 && <span className="hidden rounded-full bg-gold/15 px-2 py-0.5 text-[11px] font-bold text-[#9a6400] md:inline">Day {l.drip_days}</span>}
                  {l.is_preview && !access && <span className="hidden rounded-full bg-ok/10 px-2 py-0.5 text-[11px] font-bold text-ok sm:inline">Free preview</span>}
                  <span className="shrink-0 text-[12px] tabular-nums text-faint">{l.duration_min} min</span>
                  {open ? <ChevronDown className="size-4 shrink-0 text-faint transition-transform group-open:rotate-180" /> : <Lock className="size-4 shrink-0 text-faint" />}
                </summary>
                <div className="px-4 pb-4 pl-[60px] text-[14px] leading-relaxed text-muted">
                  {open ? (
                    <>
                      <p className="line-clamp-3">{l.body}</p>
                      <Link href={`/learn/${slug}/play?l=${l.id}`} className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand hover:underline">
                        <PlayCircle className="size-4" /> {access ? "Open lesson" : "Watch the free preview"}
                      </Link>
                    </>
                  ) : (
                    <p>Unlocks when you enrol.</p>
                  )}
                </div>
              </details>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
