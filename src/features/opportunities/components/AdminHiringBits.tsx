"use client";

import { Loader2 } from "lucide-react";
import { Input, Select, Textarea } from "@/components/ui/Form";
import { cn } from "@/lib/utils";
import { PLAN_LABEL } from "@/features/home/planRank";
import type { ActionState } from "../types";
import { useAct } from "./useAct";

type Act = (p: ActionState, fd: FormData) => Promise<ActionState>;

/** Approve / send back / pause / close / feature a posting. */
export function JobDecisionForm({ id, status, featured, owner, action }: { id: number; status: string; featured: boolean; owner: "sky" | "entrepreneur"; action: Act }) {
  const [, act, pending] = useAct(action);
  const btn = (decision: string, label: string, tone: "brand" | "danger" | "outline" = "outline") => (
    <button name="decision" value={decision} disabled={pending} className={cn("inline-flex h-8 items-center gap-1 rounded-full px-3 text-[12px] font-semibold disabled:opacity-60", tone === "brand" && "bg-brand text-white", tone === "danger" && "bg-sale/10 text-sale hover:bg-sale hover:text-white", tone === "outline" && "border border-line hover:border-ink")}>
      {pending && <Loader2 className="size-3 animate-spin" />}{label}
    </button>
  );
  return (
    <form action={act} className="flex flex-wrap items-center gap-1.5">
      <input type="hidden" name="id" value={id} />
      {(status === "pending" || status === "rejected" || status === "draft") && owner === "entrepreneur" && btn("approve", "Approve", "brand")}
      {status === "pending" && <><Input name="note" placeholder="Reason if sending back" className="h-8 w-44 rounded-full text-[12px]" maxLength={300} />{btn("reject", "Send back", "danger")}</>}
      {status === "open" && btn("pause", "Pause")}
      {status === "paused" && btn("reopen", "Reopen")}
      {["open", "paused", "pending", "draft"].includes(status) && btn("close", "Close", "danger")}
      {status === "open" && btn(featured ? "unfeature" : "feature", featured ? "Unfeature" : "Feature")}
    </form>
  );
}

export function HiringSettingsForm({ settings, action }: { settings: Record<string, string>; action: Act }) {
  const [, act, pending] = useAct(action);
  const lim = (k: string, plan: keyof typeof PLAN_LABEL, d: string) => (
    <label key={k} className="text-[13px] font-medium">{PLAN_LABEL[plan]}<Input name={k} type="number" min={0} max={10000} defaultValue={settings[k] ?? d} className="mt-1" /></label>
  );
  return (
    <form action={act} className="max-w-2xl space-y-5">
      <label className="flex items-start gap-3 rounded-2xl border border-line bg-white p-4 text-[14px]">
        <input type="checkbox" name="moderate_posts" defaultChecked={settings.moderate_posts !== "0"} className="mt-0.5 size-4 accent-brand" />
        <span><b>Review every company posting before it goes public.</b><br /><span className="text-muted">Keeps spam and misleading ads off Opportunities. Edits to the title or text are re-checked.</span></span>
      </label>
      <div className="rounded-2xl border border-line bg-white p-4">
        <p className="text-[14px] font-semibold">Live postings allowed per plan</p>
        <p className="text-[12.5px] text-muted">Counts postings that are waiting for review, open or paused. Closed and draft ones are free.</p>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {lim("limit_spark", "spark", "1")}{lim("limit_ignite", "ignite", "3")}{lim("limit_ascend", "ascend", "8")}{lim("limit_summit", "summit", "20")}{lim("limit_titan", "titan", "40")}{lim("limit_empire", "empire", "100")}
        </div>
      </div>
      <div className="grid gap-3 rounded-2xl border border-line bg-white p-4 sm:grid-cols-2">
        <label className="text-[13px] font-medium">“Hire through Sky” needs at least
          <Select name="sky_screening_min_plan" defaultValue={settings.sky_screening_min_plan ?? "ignite"} className="mt-1">{(Object.keys(PLAN_LABEL) as (keyof typeof PLAN_LABEL)[]).map((p) => <option key={p} value={p}>{PLAN_LABEL[p]}</option>)}</Select></label>
        <label className="text-[13px] font-medium">Screening promise (hours)<Input name="sla_screening_hours" type="number" min={1} max={720} defaultValue={settings.sla_screening_hours ?? "48"} className="mt-1" /></label>
      </div>
      <button disabled={pending} className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-6 text-sm font-semibold text-white disabled:opacity-60">{pending && <Loader2 className="size-4 animate-spin" />} Save settings</button>
    </form>
  );
}

export function RejectNote() {
  return <Textarea name="note" rows={2} maxLength={300} placeholder="Reason" />;
}
