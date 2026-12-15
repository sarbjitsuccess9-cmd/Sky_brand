import Link from "next/link";
import { Check, CircleDot } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { CLIENT_STATUS_LABEL, TRACK_STEPS, stepIndex, type CaseRow } from "../types";

/** The five-step tracker a client sees ("Received → Your papers → Review → Filed → Done"). */
export function StepTracker({ status }: { status: string }) {
  const held = status === "on_hold" || status === "cancelled";
  const at = status === "done" ? TRACK_STEPS.length : stepIndex(status);
  return (
    <ol className="flex items-start" aria-label="Progress">
      {TRACK_STEPS.map((s, i) => {
        const done = !held && i < at, current = !held && i === at;
        return (
          <li key={s.key} className="relative flex min-w-0 flex-1 flex-col items-center text-center">
            {i > 0 && <span className={cn("absolute right-1/2 top-[13px] h-0.5 w-full", !held && i <= at ? "bg-ok" : "bg-line")} aria-hidden />}
            <span className={cn("relative z-10 grid size-7 place-items-center rounded-full text-[11px] font-bold ring-4 ring-white", done ? "bg-ok text-white" : current ? "bg-brand text-white" : "bg-mist text-faint")}>
              {done ? <Check className="size-4" /> : current ? <CircleDot className="size-4" /> : i + 1}
            </span>
            <span className={cn("mt-1.5 px-0.5 text-[11px] leading-tight sm:text-[12px]", current ? "font-bold text-ink" : "text-muted")}>{s.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function CaseCard({ c }: { c: CaseRow }) {
  const need = Number(c.items_pending);
  return (
    <Link href={`/engine/documents/cases/${c.code}`} className="block rounded-2xl border border-line bg-white p-4 transition hover:border-brand hover:shadow-sm">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[14.5px] font-semibold">{c.title}</p>
          <p className="text-[12px] text-muted">{CLIENT_STATUS_LABEL[c.status]} · started {formatDate(c.created_at, { day: "numeric", month: "short" })}</p>
        </div>
        {need > 0 && !["done", "cancelled"].includes(c.status) ? <span className="rounded-full bg-warn/10 px-2.5 py-1 text-[11px] font-bold text-warn">{need} paper{need > 1 ? "s" : ""} needed</span> : c.status === "done" ? <span className="rounded-full bg-ok/10 px-2.5 py-1 text-[11px] font-bold text-ok">Done</span> : null}
      </div>
      <StepTracker status={c.status} />
    </Link>
  );
}

