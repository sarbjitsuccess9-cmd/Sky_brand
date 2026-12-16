import { Check } from "lucide-react";
import { Character } from "@/components/ui/characters";
import { resolveImage } from "@/lib/media";
import { cn } from "@/lib/utils";
import { stepText, ui, type StepDTO, type TourDTO } from "../types";

/**
 * One tutorial step as a card: guide character, title, plain words, optional picture or short silent loop, tick-list and a button.
 * Used by the live tour (spotlight), the admin preview and the public tutorial pages, so they always look the same.
 */
export function StepCard({
  step, tour, lang, index, total, footer, className, compact, showCount = true,
}: {
  step: StepDTO; tour: Pick<TourDTO, "pose">; lang: string; index: number; total: number; footer?: React.ReactNode; className?: string; compact?: boolean; showCount?: boolean;
}) {
  const t = stepText(step, lang);
  const pose = step.pose ?? tour.pose;
  return (
    <div className={cn("overflow-hidden rounded-3xl border border-line bg-white text-ink shadow-lift", className)}>
      {step.video ? (
        <video src={step.video} muted loop autoPlay playsInline preload="metadata" aria-hidden className="aspect-video w-full bg-night object-cover motion-reduce:hidden" />
      ) : step.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={resolveImage(step.image)} alt="" loading="lazy" decoding="async" className="aspect-[16/9] w-full object-cover" />
      ) : null}
      <div className={cn("flex items-start gap-3 p-4", compact && "p-3")}>
        <Character pose={pose} mood={step.mood ?? undefined} size={compact ? 52 : 68} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          {showCount && (
            <p className="eyebrow !text-[10.5px]">
              {ui(lang, "step")} {index + 1} {ui(lang, "of")} {total}
            </p>
          )}
          <h3 className="mt-0.5 font-display text-[17px] font-extrabold leading-snug tracking-tight">{t.title}</h3>
          <p className="mt-1 whitespace-pre-line text-[14px] leading-relaxed text-muted">{t.body}</p>
          {t.checklist.length > 0 && (
            <ul className="mt-2.5 space-y-1.5">
              {t.checklist.map((c, i) => (
                <li key={i} className="flex items-start gap-2 text-[13.5px] leading-snug">
                  <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-ok/15 text-ok"><Check className="size-3" strokeWidth={3} /></span>
                  <span>{c}</span>
                </li>
              ))}
            </ul>
          )}
          {step.ctaHref && t.ctaLabel && (
            <a href={step.ctaHref} className="mt-3 inline-flex h-9 items-center rounded-full border border-line px-4 text-[13px] font-semibold text-brand hover:border-brand">
              {t.ctaLabel}
            </a>
          )}
        </div>
      </div>
      {footer}
    </div>
  );
}
