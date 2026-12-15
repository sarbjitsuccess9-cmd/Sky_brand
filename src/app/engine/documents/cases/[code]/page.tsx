import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, Download, FileText, MessageSquare } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { Panel } from "@/features/engine/shared/ui";
import { caseDetail, clientCase } from "@/features/docmgmt/queries";
import { StepTracker } from "@/features/docmgmt/components/CaseTracker";
import { MessageAdvisor, UploadPaper } from "@/features/docmgmt/components/ClientForms";
import { CLIENT_STATUS_LABEL, ITEM_LABEL, ITEM_TONE } from "@/features/docmgmt/types";
import { formatDate, formatINR, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Your filing" };
const TONE: Record<string, string> = { warn: "bg-warn/10 text-warn", brand: "bg-brand-50 text-brand-700", ok: "bg-ok/10 text-ok", sale: "bg-sale/10 text-sale", muted: "bg-mist text-muted" };

export default async function MyCasePage({ params }: { params: Promise<{ code: string }> }) {
  const { me } = await getEngine();
  const { code } = await params;
  const c = await clientCase("entrepreneur", me.id, code.toUpperCase());
  if (!c) notFound();
  const d = await caseDetail(c.id, false);
  const open = !["done", "cancelled"].includes(c.status);
  const byItem = new Map<number | null, typeof d.files>();
  for (const f of d.files) if (!f.deliverable) byItem.set(f.item_id, [...(byItem.get(f.item_id) ?? []), f]);
  const delivered = d.files.filter((f) => f.deliverable);
  const need = Number(c.items_pending);

  return (
    <div className="space-y-5">
      <Link href="/engine/documents" className="inline-flex items-center gap-1 text-[13px] font-medium text-muted hover:text-ink"><ArrowLeft className="size-4" /> All documents</Link>
      <div className="rounded-3xl border border-line bg-white p-5 sm:p-6">
        <p className="eyebrow">{c.type_name} · {c.code}</p>
        <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight">{c.title}</h1>
        <p className="mt-1 text-[14px] text-muted">{CLIENT_STATUS_LABEL[c.status]}{c.assignee_name ? ` · looked after by ${c.assignee_name.trim()}` : ""}{c.due_at && open ? ` · we aim to finish by ${formatDate(c.due_at, { day: "numeric", month: "short" })}` : ""}</p>
        <div className="mt-5"><StepTracker status={c.status} /></div>
        {c.reference_no && <p className="mt-4 rounded-xl bg-ok/10 px-3 py-2 text-[13px] font-semibold text-ok">Registration / reference number: {c.reference_no}</p>}
        {Number(c.fee) > 0 && <p className="mt-2 text-[12.5px] text-muted">Service fee {formatINR(Number(c.fee))} · {c.fee_status === "paid" ? "paid" : c.fee_status === "waived" ? "waived" : "payable to your advisor"}</p>}
      </div>

      {delivered.length > 0 && (
        <Panel title="Ready for you" description="Your finished papers. Download and keep them safe.">
          <ul className="space-y-2">
            {delivered.map((f) => (
              <li key={f.id}><a href={`/api/docmgmt/file/${f.id}`} target="_blank" className="flex items-center gap-3 rounded-2xl bg-ok/5 p-3 text-[13.5px] font-semibold ring-1 ring-ok/20 hover:bg-ok/10"><Download className="size-4 text-ok" /><span className="min-w-0 flex-1 truncate">{f.original_name}</span><span className="text-[11.5px] font-normal text-muted">{formatDate(f.created_at, { day: "numeric", month: "short" })}</span></a></li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title={need > 0 && open ? `Your papers — ${need} still needed` : "Your papers"} description="Send each paper as a PDF or a clear photo. We'll check it and tell you if anything needs a fix.">
        <ul className="space-y-3">
          {d.items.map((i) => {
            const files = byItem.get(i.id) ?? [];
            const info = i.kind === "info";
            return (
              <li key={i.id} className={cn("rounded-2xl border p-3.5", i.status === "rejected" ? "border-sale/40 bg-sale/5" : "border-line bg-white")}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cn("grid size-6 shrink-0 place-items-center rounded-full", i.status === "accepted" ? "bg-ok text-white" : "bg-mist text-faint")}>{i.status === "accepted" ? <Check className="size-3.5" /> : <FileText className="size-3.5" />}</span>
                  <p className="min-w-0 flex-1 basis-40 text-[13.5px] font-semibold">{i.label}{!i.required && <span className="ml-1 text-[11px] font-normal text-faint">optional</span>}</p>
                  {!info && <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-bold", TONE[ITEM_TONE[i.status] ?? "muted"])}>{ITEM_LABEL[i.status]}</span>}
                </div>
                {i.help && <p className="mt-1 pl-8 text-[12px] text-muted">{i.help}</p>}
                {i.status === "rejected" && i.note && <p className="mt-1.5 pl-8 text-[12.5px] font-semibold text-sale">Please fix: {i.note}</p>}
                {files.length > 0 && <p className="mt-1.5 pl-8 text-[12px] text-muted">Sent: <a href={`/api/docmgmt/file/${files[0]!.id}`} target="_blank" className="font-semibold text-brand hover:underline">{files[0]!.original_name}</a> · {timeAgo(files[0]!.created_at)}</p>}
                {!info && open && i.status !== "accepted" && i.status !== "na" && <div className="mt-2.5 pl-8"><UploadPaper caseId={c.id} itemId={i.id} replace={files.length > 0} /></div>}
              </li>
            );
          })}
          {d.items.length === 0 && <li className="text-[13px] text-muted">No papers are needed from you right now.</li>}
        </ul>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <Panel title="Talk to your advisor" action={<MessageSquare className="size-5 text-faint" />}>
          {open && <div className="mb-4"><MessageAdvisor caseId={c.id} /></div>}
          {d.notes.length === 0 ? <p className="text-[13px] text-muted">No messages yet.</p> : (
            <ul className="space-y-2.5">
              {d.notes.map((n) => (
                <li key={n.id} className={cn("rounded-2xl p-3 text-[13px]", n.author_kind === "client" ? "bg-brand-50" : "bg-mist")}>
                  <p className="whitespace-pre-wrap">{n.body}</p>
                  <p className="mt-1 text-[11.5px] text-muted">{n.author_kind === "client" ? "You" : n.author_name?.trim() || "Your advisor"} · {timeAgo(n.created_at)}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        {c.renewal_due_at && (
          <Panel title="Renewal">
            <p className="text-[13.5px]">This comes up again on <b>{formatDate(c.renewal_due_at, { day: "numeric", month: "long", year: "numeric" })}</b>. We'll remind you ahead of time.</p>
          </Panel>
        )}
      </div>
    </div>
  );
}
