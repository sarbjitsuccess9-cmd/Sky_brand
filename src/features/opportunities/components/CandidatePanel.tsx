"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarClock, Download, ExternalLink, Loader2, Mail, MapPin, Phone, Star } from "lucide-react";
import { Badge } from "@/components/ui/Bits";
import { Input, Select, Textarea } from "@/components/ui/Form";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CandidateDetail } from "../queries";
import { INTERVIEW_MODES, ROUND_LABEL, STAGE_LABEL, STAGE_TONE, type ActionState, type Stage } from "../types";
import { useAct } from "./useAct";

type Act = (p: ActionState, fd: FormData) => Promise<ActionState>;
export type PanelActions = { move: Act; note: Act; message: Act; interview: Act; interviewStatus: Act; assign?: Act; erase?: Act };

const stamp = (v: string) => new Date(`${v.replace(" ", "T")}+05:30`).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const WHO: Record<string, string> = { candidate: "Candidate", sky_hr: "Sky HR", company: "Company", system: "System" };
const card = "rounded-2xl border border-line bg-white p-4 sm:p-5";
const h = "font-display text-[16px] font-bold tracking-tight";

function Submit({ pending, children, tone = "dark" }: { pending: boolean; children: React.ReactNode; tone?: "dark" | "brand" | "danger" | "ok" | "outline" }) {
  return (
    <button disabled={pending} className={cn("inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 text-[13px] font-semibold disabled:opacity-60",
      tone === "dark" && "bg-ink text-white", tone === "brand" && "bg-brand text-white", tone === "danger" && "bg-sale/10 text-sale hover:bg-sale hover:text-white", tone === "ok" && "bg-ok text-white", tone === "outline" && "border border-line hover:border-ink")}>
      {pending && <Loader2 className="size-3.5 animate-spin" />}{children}
    </button>
  );
}

function MovePanel({ d, moves, act, viewer }: { d: CandidateDetail; moves: Stage[]; act: Act; viewer: "company" | "sky" }) {
  const [, action, pending] = useAct(act);
  const sharing = viewer === "sky" && d.job.hire_mode === "sky" && !d.app.visible_to_company && moves.includes("shortlisted");
  if (!moves.length) return <p className="text-[13px] text-muted">{d.app.stage === "hired" ? "This candidate is hired. Nothing left to do." : d.app.stage === "withdrawn" ? "The candidate withdrew." : viewer === "sky" && d.app.visible_to_company ? "Handed over to the company. They run the next rounds." : "No moves available at this stage."}</p>;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="app_id" value={d.app.id} /><input type="hidden" name="job_id" value={d.job.id} />
      <Textarea name="note" rows={2} maxLength={300} placeholder="Note for the candidate (required when not selecting)" aria-label="Note for the candidate" />
      {sharing && <Textarea name="summary" rows={3} maxLength={460} placeholder="Short summary for the company (why this person fits). Shown to the company with the profile." aria-label="Summary for the company" />}
      <div className="flex flex-wrap gap-2">
        {moves.map((m) => (
          <button key={m} name="to" value={m} disabled={pending} className={cn("inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold disabled:opacity-60",
            m === "rejected" ? "bg-sale/10 text-sale hover:bg-sale hover:text-white" : m === "hired" ? "bg-ok text-white" : m === "shortlisted" && sharing ? "bg-brand text-white" : "border border-line hover:border-ink")}>
            {pending && <Loader2 className="size-3.5 animate-spin" />}{m === "shortlisted" && sharing ? "Shortlist and hand to company" : m === "rejected" ? "Not selected" : `Move to ${STAGE_LABEL[m]}`}
          </button>
        ))}
      </div>
    </form>
  );
}

function Notes({ d, act, scopeLabel }: { d: CandidateDetail; act: Act; scopeLabel: string }) {
  const [, action, pending] = useAct(act);
  return (
    <div className={card}>
      <h3 className={h}>Private notes</h3>
      <p className="text-[12.5px] text-muted">{scopeLabel}</p>
      <form action={action} className="mt-3 space-y-2">
        <input type="hidden" name="app_id" value={d.app.id} /><input type="hidden" name="job_id" value={d.job.id} />
        <Textarea name="body" rows={2} maxLength={2000} placeholder="What did you notice?" aria-label="Note" />
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-[13px] text-muted">Score <Select name="score" className="h-10 w-24 rounded-full text-[13px]" defaultValue=""><option value="">None</option>{[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>{n}/10</option>)}</Select></label>
          <Submit pending={pending}>Save note</Submit>
        </div>
      </form>
      <ul className="mt-4 space-y-2.5">
        {d.notes.map((n) => (
          <li key={n.id} className="rounded-xl bg-mist p-3 text-[13.5px]">
            <p className="whitespace-pre-wrap">{n.body}</p>
            <p className="mt-1 flex items-center gap-2 text-[11.5px] text-muted">{n.author_name} · {formatDate(n.created_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}{n.score != null && <Badge tone="gold"><Star className="size-3" /> {n.score}/10</Badge>}</p>
          </li>
        ))}
        {!d.notes.length && <li className="text-[13px] text-muted">No notes yet.</li>}
      </ul>
    </div>
  );
}

function Messages({ d, act, who }: { d: CandidateDetail; act: Act; who: "company" | "sky" }) {
  const [, action, pending] = useAct(act);
  return (
    <div className={card}>
      <h3 className={h}>Messages with the candidate</h3>
      <div className="mt-3 max-h-80 space-y-2 overflow-y-auto">
        {d.messages.map((m) => (
          <div key={m.id} className={cn("max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13.5px]", m.sender === "candidate" ? "bg-mist" : "ml-auto bg-brand text-white")}>
            <p className="whitespace-pre-wrap">{m.body}</p>
            <p className={cn("mt-1 text-[11px]", m.sender === "candidate" ? "text-muted" : "text-white/70")}>{m.sender === "candidate" ? d.app.name : m.sender_name || WHO[m.sender]} · {formatDate(m.created_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</p>
          </div>
        ))}
        {!d.messages.length && <p className="text-[13px] text-muted">Nothing yet. The candidate is notified when you write.</p>}
      </div>
      <form action={action} className="mt-3 space-y-2">
        <input type="hidden" name="app_id" value={d.app.id} /><input type="hidden" name="job_id" value={d.job.id} />
        <Textarea name="body" rows={2} maxLength={2000} required placeholder={who === "sky" ? "Write as Sky HR" : "Write to the candidate"} aria-label="Message" />
        <Submit pending={pending} tone="brand">Send</Submit>
      </form>
    </div>
  );
}

function Interviews({ d, actions, viewer }: { d: CandidateDetail; actions: PanelActions; viewer: "company" | "sky" }) {
  const [, schedule, pending] = useAct(actions.interview);
  const [, setStatus, p2] = useAct(actions.interviewStatus);
  const rounds = viewer === "sky" ? Object.entries(ROUND_LABEL) : Object.entries(ROUND_LABEL).filter(([k]) => k !== "sky_hr");
  const closed = ["hired", "rejected", "withdrawn"].includes(d.app.stage);
  return (
    <div className={card}>
      <h3 className={h}>Interviews</h3>
      <ul className="mt-3 space-y-2.5">
        {d.interviews.map((i) => (
          <li key={i.id} className="rounded-xl bg-mist p-3 text-[13.5px]">
            <div className="flex flex-wrap items-center gap-2">
              <CalendarClock className="size-4 text-brand" />
              <span className="font-semibold">{ROUND_LABEL[i.round_kind]}</span>
              <span>{stamp(i.scheduled_at)} IST · {i.duration_min} min · {i.mode}</span>
              <Badge tone={i.status === "scheduled" ? "brand" : i.status === "done" ? "ok" : "muted"}>{i.status.replace("_", " ")}</Badge>
            </div>
            {(i.where_or_link || i.interviewer) && <p className="mt-1 text-muted">{i.interviewer ? `With ${i.interviewer}. ` : ""}{i.where_or_link}</p>}
            {i.feedback && <p className="mt-1 whitespace-pre-wrap">{i.feedback}</p>}
            {i.status === "scheduled" && (
              <form action={setStatus} className="mt-2 flex flex-wrap items-center gap-2">
                <input type="hidden" name="app_id" value={d.app.id} /><input type="hidden" name="job_id" value={d.job.id} /><input type="hidden" name="iv_id" value={i.id} />
                <Input name="feedback" placeholder="Feedback (optional)" className="h-9 min-w-40 flex-1 rounded-full text-[13px]" maxLength={1000} />
                <button name="status" value="done" disabled={p2} className="h-9 rounded-full bg-ok px-3 text-[12px] font-semibold text-white">Done</button>
                <button name="status" value="no_show" disabled={p2} className="h-9 rounded-full border border-line px-3 text-[12px] font-semibold">No show</button>
                <button name="status" value="cancelled" disabled={p2} className="h-9 rounded-full border border-line px-3 text-[12px] font-semibold text-sale">Cancel</button>
              </form>
            )}
          </li>
        ))}
        {!d.interviews.length && <li className="text-[13px] text-muted">Nothing scheduled.</li>}
      </ul>
      {!closed && (
        <form action={schedule} className="mt-4 grid gap-2 border-t border-line pt-4 sm:grid-cols-2">
          <input type="hidden" name="app_id" value={d.app.id} /><input type="hidden" name="job_id" value={d.job.id} />
          <Select name="round" aria-label="Round" defaultValue={viewer === "sky" ? "sky_hr" : "company_hr"}>{rounds.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
          <Select name="mode" aria-label="Mode" defaultValue="video">{INTERVIEW_MODES.map((m) => <option key={m} value={m}>{m}</option>)}</Select>
          <label className="text-[12px] text-muted">Date and time (IST)<Input type="datetime-local" name="at" required className="mt-1" /></label>
          <label className="text-[12px] text-muted">Minutes<Input type="number" name="minutes" min={10} max={240} defaultValue={30} className="mt-1" /></label>
          <Input name="where" placeholder="Meeting link or address" maxLength={255} className="sm:col-span-2" />
          <Input name="interviewer" placeholder="Interviewer name" maxLength={120} className="sm:col-span-2" />
          <div className="sm:col-span-2"><Submit pending={pending} tone="brand">Schedule and tell the candidate</Submit></div>
        </form>
      )}
    </div>
  );
}

function Erase({ d, act }: { d: CandidateDetail; act: Act }) {
  const [armed, setArmed] = useState(false);
  const [, action, pending] = useAct(act);
  return (
    <form action={action} className="text-[12.5px]">
      <input type="hidden" name="app_id" value={d.app.id} />
      {armed ? <span className="inline-flex items-center gap-2 text-sale">Erase this candidate and their CV for good? <button disabled={pending} className="font-semibold underline">Yes, erase</button> <button type="button" onClick={() => setArmed(false)} className="text-muted underline">Cancel</button></span>
        : <button type="button" onClick={() => setArmed(true)} className="text-muted underline">Erase candidate data (privacy request)</button>}
    </form>
  );
}

function Assign({ d, act, hr, me }: { d: CandidateDetail; act: Act; hr: { id: number; name: string }[]; me: number }) {
  const [, action, pending] = useAct(act);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="app_id" value={d.app.id} />
      <Select name="hr" defaultValue={d.app.hr_owner ?? ""} className="h-10 w-auto min-w-44 rounded-full text-[13px]" aria-label="Assigned to">
        <option value="">Unassigned (shared queue)</option>
        {hr.map((p) => <option key={p.id} value={p.id}>{p.name}{p.id === me ? " (me)" : ""}</option>)}
      </Select>
      <Submit pending={pending} tone="outline">Assign</Submit>
    </form>
  );
}

export function CandidatePanel({ viewer, data: d, moves, actions, hr = [], me = 0, backHref }: { viewer: "company" | "sky"; data: CandidateDetail; moves: Stage[]; actions: PanelActions; hr?: { id: number; name: string }[]; me?: number; backHref: string }) {
  const a = d.app;
  return (
    <div className="space-y-5">
      <div className={card}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <Link href={backHref} className="text-[12.5px] font-semibold text-brand">← Back</Link>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight">{a.name}</h2>
            {a.headline && <p className="text-[14px] text-muted">{a.headline}</p>}
            <p className="mt-1 text-[13px] text-muted">for <b className="text-ink">{d.job.title}</b>{viewer === "sky" ? ` · ${d.job.company_name}` : ""}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={STAGE_TONE[a.stage]}>{STAGE_LABEL[a.stage]}</Badge>
            {viewer === "sky" && a.sky_score != null && <Badge tone="gold"><Star className="size-3" /> Sky {a.sky_score}/10</Badge>}
            {a.company_score != null && <Badge tone="gold"><Star className="size-3" /> {viewer === "sky" ? "Company" : "You"} {a.company_score}/10</Badge>}
          </div>
        </div>
        <dl className="mt-4 grid gap-x-6 gap-y-2 text-[13.5px] sm:grid-cols-2">
          <div className="flex items-center gap-2"><Mail className="size-4 text-faint" /><a href={`mailto:${a.email}`} className="truncate font-medium hover:text-brand">{a.email}</a></div>
          {a.phone && <div className="flex items-center gap-2"><Phone className="size-4 text-faint" /><a href={`tel:${a.phone}`} className="font-medium hover:text-brand">{a.phone}</a></div>}
          {a.city && <div className="flex items-center gap-2"><MapPin className="size-4 text-faint" />{a.city}</div>}
          {a.experience_years != null && <div><span className="text-muted">Experience:</span> {a.experience_years} yrs</div>}
          {a.expected_pay && <div><span className="text-muted">Expects:</span> {a.expected_pay}</div>}
          {a.notice_days != null && <div><span className="text-muted">Notice:</span> {a.notice_days} days</div>}
          <div><span className="text-muted">Applied:</span> {formatDate(a.created_at)} {a.applicant_role ? <Badge tone="muted">member</Badge> : <Badge tone="muted">guest</Badge>}</div>
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          {a.resume_path && <a href={`/api/hiring/resume/${a.id}`} className="inline-flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-[13px] font-semibold text-white"><Download className="size-4" /> CV ({a.resume_name})</a>}
          {a.portfolio_url && <a href={a.portfolio_url} target="_blank" rel="noreferrer noopener nofollow" className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-[13px] font-semibold hover:border-ink"><ExternalLink className="size-4" /> Portfolio</a>}
        </div>
        {a.cover_note && <p className="mt-4 whitespace-pre-wrap rounded-xl bg-mist p-3.5 text-[14px]">{a.cover_note}</p>}
        {a.reject_reason && a.stage === "rejected" && <p className="mt-3 rounded-xl bg-sale/10 p-3 text-[13.5px] text-sale">Reason: {a.reject_reason}</p>}
      </div>

      <div className={card}>
        <h3 className={h}>Move this candidate</h3>
        <div className="mt-3"><MovePanel d={d} moves={moves} act={actions.move} viewer={viewer} /></div>
        {viewer === "sky" && actions.assign && <div className="mt-4 border-t border-line pt-4"><Assign d={d} act={actions.assign} hr={hr} me={me} /></div>}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Notes d={d} act={actions.note} scopeLabel={viewer === "sky" ? "Only Sky HR sees these. The company never does." : "Only your team sees these. The candidate and Sky never do."} />
        <Messages d={d} act={actions.message} who={viewer} />
      </div>
      <Interviews d={d} actions={actions} viewer={viewer} />

      <div className={card}>
        <h3 className={h}>History</h3>
        <ol className="mt-3 space-y-2 border-l-2 border-line pl-4 text-[13px]">
          {d.events.map((e) => (
            <li key={e.id}>
              <p className="font-medium">{e.to_stage ? STAGE_LABEL[e.to_stage as Stage] ?? e.to_stage : e.note}{e.to_stage && e.note ? <span className="font-normal text-muted"> · {e.note}</span> : null}</p>
              <p className="text-[11.5px] text-faint">{WHO[e.who]} · {formatDate(e.created_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</p>
            </li>
          ))}
        </ol>
      </div>
      {viewer === "sky" && actions.erase && <Erase d={d} act={actions.erase} />}
    </div>
  );
}
