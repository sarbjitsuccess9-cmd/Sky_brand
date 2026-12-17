import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { STAGE_LABEL, type Stage } from "../types";

/** Progress dots for a candidate (server-safe). `flow` is the list of stages this posting uses. */
export function StageBar({ flow, stage, labels = STAGE_LABEL }: { flow: Stage[]; stage: Stage; labels?: Record<Stage, string> }) {
  const closed = stage === "rejected" || stage === "withdrawn";
  const at = flow.indexOf(stage);
  return (
    <ol className="flex w-full items-start gap-0" aria-label="Progress">
      {flow.map((s, i) => {
        const done = !closed && at > i;
        const now = !closed && at === i;
        return (
          <li key={s} className="relative flex min-w-0 flex-1 flex-col items-center text-center">
            {i > 0 && <span className={cn("absolute left-[-50%] right-[50%] top-[11px] h-0.5", !closed && at >= i ? "bg-brand" : "bg-line")} aria-hidden />}
            <span className={cn("relative z-10 grid size-6 place-items-center rounded-full text-[10px] font-bold ring-2 ring-white", done ? "bg-brand text-white" : now ? "bg-brand text-white shadow-glow" : "bg-mist text-faint")}>
              {done ? <Check className="size-3.5" /> : i + 1}
            </span>
            <span className={cn("mt-1.5 px-0.5 text-[10.5px] font-semibold leading-tight sm:text-[11px]", now ? "text-brand" : done ? "text-ink" : "text-faint")}>{labels[s]}</span>
          </li>
        );
      })}
    </ol>
  );
}
