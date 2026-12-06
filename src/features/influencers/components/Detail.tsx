import { CheckCircle2, CircleDot, ExternalLink, FileText, Film, MessageSquareWarning, Paperclip } from "lucide-react";
import { formatDate, formatINR, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { csv, deliverableLabel, DISCLOSURE, goalLabel, payModelLabel, platformMeta, rightsLabel } from "../config";
import type { Deliverable, EngagementRow, TimelineEvent } from "../queries";

type Brief = Pick<EngagementRow, "title" | "brand_name" | "goal" | "product_link" | "deliverables" | "platforms" | "budget" | "deadline" | "usage_rights" | "pay_model" | "commission_pct" | "per_lead_amount" | "brief_text" | "brief_file_url">;

export const deliverablesText = (s: string) => csv(s).map((x) => { const [k, n] = x.split(":"); return `${n}× ${deliverableLabel(k!)}`; }).join(", ");

/** The brief, shown identically to the creator and the brand. */
export function BriefSummary({ b, offer }: { b: Brief; offer?: number }) {
  const rows: [string, React.ReactNode][] = [
    ["Goal", goalLabel(b.goal)],
    ["Wanted", deliverablesText(b.deliverables) || "—"],
    ["Post on", csv(b.platforms).map((p) => platformMeta(p)?.label ?? p).join(", ") || "Creator's choice"],
    ["Pay", b.pay_model === "fixed" ? `${formatINR(offer ?? b.budget)} fixed` : b.pay_model === "per_sale" ? `${b.commission_pct}% of every sale` : b.pay_model === "per_lead" ? `${formatINR(b.per_lead_amount)} per lead` : `${formatINR(offer ?? b.budget)} + ${b.commission_pct}% of sales`],
    ["Deliver by", b.deadline ? formatDate(b.deadline) : "Flexible"],
    ["Usage rights", rightsLabel(b.usage_rights)],
  ];
  return (
    <div className="space-y-4">
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k}><dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">{k}</dt><dd className="text-[14.5px] font-medium">{v}</dd></div>
        ))}
      </dl>
      {b.product_link && <a href={b.product_link} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-brand hover:underline"><ExternalLink className="size-4" /> Product / brand link</a>}
      {b.brief_text && <div className="whitespace-pre-line rounded-2xl bg-mist p-4 text-[14px] leading-relaxed text-ink/85">{b.brief_text}</div>}
      {b.brief_file_url && <a href={b.brief_file_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-[13px] font-semibold hover:border-ink"><Paperclip className="size-4" /> Brief attachment</a>}
      <p className="flex gap-2 rounded-xl bg-warn/10 px-3 py-2 text-[12.5px] leading-snug"><MessageSquareWarning className="mt-0.5 size-4 shrink-0 text-warn" /> {DISCLOSURE}</p>
    </div>
  );
}

export function Timeline({ events }: { events: TimelineEvent[] }) {
  return (
    <ol className="relative space-y-4 border-l border-line pl-5">
      {events.map((e, i) => (
        <li key={e.id} className="relative">
          <span className={cn("absolute -left-[27px] top-0.5 grid size-4 place-items-center rounded-full bg-white", i === events.length - 1 ? "text-brand" : "text-ok")}>
            {i === events.length - 1 ? <CircleDot className="size-4" /> : <CheckCircle2 className="size-4" />}
          </span>
          <p className="text-[13.5px] font-semibold capitalize">{e.kind.replace("_", " ")} <span className="font-normal normal-case text-muted">· {e.actor} · {timeAgo(e.created_at)}</span></p>
          {e.note && <p className="text-[13px] text-muted">{e.note}</p>}
        </li>
      ))}
    </ol>
  );
}

const DTONE: Record<string, string> = { submitted: "bg-warn/15 text-warn", approved: "bg-ok/12 text-ok", revision_requested: "bg-sale/10 text-sale" };
export function DeliverableList({ items }: { items: Deliverable[] }) {
  if (!items.length) return <p className="text-[13.5px] text-muted">Nothing uploaded yet.</p>;
  return (
    <ul className="space-y-2.5">
      {items.map((d) => (
        <li key={d.id} className="rounded-2xl border border-line bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-[14px] font-semibold"><Film className="size-4 text-brand" /> {deliverableLabel(d.kind)} <span className="font-normal text-muted">· round {d.round_no}</span></p>
            <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize", DTONE[d.status])}>{d.status.replace("_", " ")}</span>
          </div>
          {d.file_url && /\.(mp4|mov|webm)$/i.test(d.file_url) && <video src={d.file_url} controls playsInline preload="metadata" className="mt-3 aspect-[9/16] max-h-[420px] w-full max-w-[240px] rounded-xl bg-night object-cover" />}
          <div className="mt-2 flex flex-wrap gap-3 text-[13px]">
            {d.link_url && <a href={d.link_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 font-semibold text-brand hover:underline"><ExternalLink className="size-3.5" /> Open link</a>}
            {d.file_url && !/\.(mp4|mov|webm)$/i.test(d.file_url) && <a href={d.file_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand hover:underline"><FileText className="size-3.5" /> Open file</a>}
          </div>
          {d.caption && <p className="mt-2 text-[13px] text-ink/80">{d.caption}</p>}
          {d.brand_feedback && <p className="mt-2 rounded-lg bg-mist px-3 py-2 text-[13px]"><b>Brand feedback:</b> {d.brand_feedback}</p>}
        </li>
      ))}
    </ul>
  );
}
