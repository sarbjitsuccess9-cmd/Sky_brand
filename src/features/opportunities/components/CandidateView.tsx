"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarClock, Loader2, MessageSquare, Video } from "lucide-react";
import { Badge } from "@/components/ui/Bits";
import { Textarea } from "@/components/ui/Form";
import { formatDate } from "@/lib/format";
import { candidateMessageAction, withdrawAction } from "../actions";
import type { CandidateApp } from "../queries";
import { FLOW, ROUND_LABEL, STAGE_FOR_CANDIDATE, STAGE_LABEL, STAGE_TONE, type Stage } from "../types";
import { StageBar } from "./StageBar";
import { useAct } from "./useAct";

const when = (v: string) => formatDate(v, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
// Interview times are IST wall-clock strings: show them as typed, not shifted into the visitor's time zone.
const ist = (v: string) => new Date(`${v.replace(" ", "T")}+05:30`).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const WHO: Record<string, string> = { candidate: "You", sky_hr: "Sky HR", company: "The company", system: "Sky" };

function Reply({ appId, token }: { appId: number; token?: string }) {
  const [, act, pending] = useAct(candidateMessageAction);
  return (
    <form action={act} className="mt-3 space-y-2">
      <input type="hidden" name="app_id" value={appId} />
      {token && <input type="hidden" name="t" value={token} />}
      <Textarea name="body" required maxLength={2000} rows={2} placeholder="Write to the hiring team" aria-label="Your message" />
      <button disabled={pending} className="inline-flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-[13px] font-semibold text-white disabled:opacity-60">{pending && <Loader2 className="size-3.5 animate-spin" />} Send</button>
    </form>
  );
}

function Withdraw({ appId, token }: { appId: number; token?: string }) {
  const [armed, setArmed] = useState(false);
  const [, act, pending] = useAct(withdrawAction);
  return (
    <form action={act} className="text-[12.5px]">
      <input type="hidden" name="app_id" value={appId} />
      {token && <input type="hidden" name="t" value={token} />}
      {armed ? (
        <span className="inline-flex items-center gap-2">Withdraw this application?
          <button disabled={pending} className="font-semibold text-sale underline">Yes, withdraw</button>
          <button type="button" onClick={() => setArmed(false)} className="text-muted underline">Keep it</button>
        </span>
      ) : <button type="button" onClick={() => setArmed(true)} className="text-muted underline">Withdraw application</button>}
    </form>
  );
}

export function CandidateView({ apps, token }: { apps: CandidateApp[]; token?: string }) {
  if (!apps.length) {
    return (
      <div className="rounded-3xl border border-dashed border-line bg-white p-10 text-center">
        <p className="font-display text-lg font-bold">No applications yet</p>
        <p className="mt-1 text-[14px] text-muted">When you apply for a role, you can follow every step here.</p>
        <Link href="/opportunities" className="mt-4 inline-flex h-11 items-center rounded-full bg-brand px-5 text-sm font-semibold text-white">Browse opportunities</Link>
      </div>
    );
  }
  return (
    <ul className="space-y-5">
      {apps.map((a) => {
        const flow: Stage[] = a.job.hire_mode === "direct" && a.job.owner_kind !== "sky" ? FLOW.filter((s) => s !== "sky_screening") : FLOW;
        const upcoming = a.interviews.filter((i) => i.status === "scheduled" && new Date(`${i.scheduled_at.replace(" ", "T")}+05:30`).getTime() > Date.now() - 3_600_000);
        const closed = ["hired", "rejected", "withdrawn"].includes(a.stage);
        return (
          <li key={a.id} id={`a${a.id}`} className="scroll-mt-24 rounded-3xl border border-line bg-white p-5 shadow-card sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <Link href={`/opportunities/${a.job.slug}`} className="font-display text-xl font-bold tracking-tight hover:text-brand">{a.job.title}</Link>
                <p className="text-[13px] text-muted">{a.job.company_name} · applied {formatDate(a.created_at)}</p>
              </div>
              <Badge tone={STAGE_TONE[a.stage]}>{STAGE_LABEL[a.stage]}</Badge>
            </div>
            <p className="mt-3 font-semibold">{STAGE_FOR_CANDIDATE[a.stage]}</p>
            {a.stage === "rejected" && a.reject_reason && <p className="mt-1 rounded-xl bg-mist p-3 text-[13.5px] text-ink/80">{a.reject_reason}</p>}
            {!["rejected", "withdrawn"].includes(a.stage) && <div className="mt-5 overflow-x-auto pb-1"><div className="min-w-[520px]"><StageBar flow={flow} stage={a.stage} /></div></div>}

            {upcoming.length > 0 && (
              <div className="mt-5 space-y-2">
                {upcoming.map((i) => (
                  <div key={i.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-brand-50 p-3.5 text-[13.5px]">
                    <CalendarClock className="size-5 shrink-0 text-brand" />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{ROUND_LABEL[i.round_kind] ?? "Interview"} · {ist(i.scheduled_at)} IST</p>
                      <p className="text-muted">{i.duration_min} min · {i.mode}{i.interviewer ? ` · with ${i.interviewer}` : ""}</p>
                    </div>
                    {i.where_or_link && (/^https?:\/\//.test(i.where_or_link) ? <a href={i.where_or_link} target="_blank" rel="noreferrer noopener" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-3.5 text-[12.5px] font-semibold text-white"><Video className="size-3.5" /> Join</a> : <span className="text-[12.5px] text-ink/80">{i.where_or_link}</span>)}
                  </div>
                ))}
              </div>
            )}

            <details className="group mt-5 border-t border-line pt-4" open={a.unread > 0}>
              <summary className="flex cursor-pointer list-none items-center gap-2 text-[14px] font-semibold">
                <MessageSquare className="size-4 text-brand" /> Messages {a.unread > 0 && <Badge tone="sale">{a.unread} new</Badge>}
                <span className="ml-auto text-[12px] font-normal text-muted group-open:hidden">Open</span>
              </summary>
              <div className="mt-3 space-y-2">
                {a.messages.length === 0 && <p className="text-[13px] text-muted">No messages yet. The team writes here when they need something from you.</p>}
                {a.messages.map((m) => (
                  <div key={m.id} className={m.sender === "candidate" ? "ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-brand px-3.5 py-2.5 text-white" : "max-w-[85%] rounded-2xl rounded-bl-md bg-mist px-3.5 py-2.5"}>
                    <p className="whitespace-pre-wrap text-[13.5px]">{m.body}</p>
                    <p className={m.sender === "candidate" ? "mt-1 text-[11px] text-white/70" : "mt-1 text-[11px] text-muted"}>{m.sender === "candidate" ? "You" : m.sender_name || WHO[m.sender]} · {when(m.created_at)}</p>
                  </div>
                ))}
              </div>
              {a.stage !== "withdrawn" && <Reply appId={a.id} token={token} />}
            </details>

            <details className="mt-4">
              <summary className="cursor-pointer text-[13px] font-semibold text-muted">History ({a.events.length})</summary>
              <ol className="mt-3 space-y-2 border-l-2 border-line pl-4 text-[13px]">
                {a.events.map((e) => (
                  <li key={e.id}>
                    <p className="font-medium">{e.to_stage ? STAGE_LABEL[e.to_stage as Stage] ?? e.to_stage : e.note}{e.to_stage && e.note ? <span className="font-normal text-muted"> · {e.note}</span> : null}</p>
                    <p className="text-[11.5px] text-faint">{WHO[e.who]} · {when(e.created_at)}</p>
                  </li>
                ))}
              </ol>
            </details>
            {!closed && <div className="mt-4"><Withdraw appId={a.id} token={token} /></div>}
          </li>
        );
      })}
    </ul>
  );
}
