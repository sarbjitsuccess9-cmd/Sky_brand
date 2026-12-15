import Link from "next/link";
import { notFound } from "next/navigation";
import { currentPro } from "@/features/pros/session";
import { Card, Heading, Pill, inr, when } from "@/features/pros/components/ui";
import { caseDeliverables, caseQuotes, caseReferrals, caseTasks, getCase } from "@/features/pros/cases";
import { stagesOf, suggestNext } from "@/features/pros/queries";
import { AddTask, CaseEditor, CloseCase, DeliverableForm, QuoteForm, QuoteStatusButtons, ReleaseCase, SuggestForm, TaskRow } from "@/features/pros/components/Forms";
import { QUOTE_LABEL, type QuoteStatus } from "@/features/pros/types";
import { query } from "@/lib/db";

export const metadata = { title: "Case" };

export default async function ProCasePage({ params }: { params: Promise<{ id: string }> }) {
  const { pro, type } = await currentPro("/pro/cases");
  const c = await getCase(pro.id, Number((await params).id));
  if (!c) notFound();
  const [tasks, files, quotes, refs, next, cats] = await Promise.all([
    caseTasks(c.id), caseDeliverables(c.id), caseQuotes(c.id), caseReferrals(c.id), suggestNext(pro.type_key, c.city, 6),
    query<{ cat_key: string; label: string }>("SELECT cat_key, label FROM sky_enquiry_categories WHERE is_active = 1 ORDER BY sort_order"),
  ]);
  const stages = stagesOf(type);
  const done = tasks.filter((t) => t.done_at).length;
  const open = c.status === "open";
  return (
    <div className="space-y-4">
      <Heading title={c.title} sub={`${c.code} · ${c.category_label ?? "Enquiry"} · ${c.city ?? "—"}${c.state ? `, ${c.state}` : ""}`}
        right={<div className="flex items-center gap-2"><Pill tone={c.status === "won" ? "ok" : open ? "brand" : "muted"}>{open ? stages.find((s) => s.key === c.stage)?.label ?? c.stage : c.status}</Pill>
          {c.thread_id ? <Link href={`/pro/messages?t=${c.thread_id}`} className="inline-flex h-9 items-center rounded-full bg-brand px-4 text-[13px] font-semibold text-white">Open chat</Link> : null}</div>} />
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          <Card title="What they asked">
            <p className="text-[13px] text-faint">From {c.first_name}{c.city ? ` in ${c.city}` : ""}</p>
            <p className="mt-1 whitespace-pre-line text-[14.5px]">{c.need_text}</p>
            {!c.thread_id && <p className="mt-3 rounded-xl bg-mist px-3 py-2 text-[13px] text-muted">This client doesn&apos;t have a Sky account, so Sky&apos;s team connects you. Contact details stay private either way.</p>}
          </Card>
          <Card title={`Checklist · ${done}/${tasks.length}`}>
            <div className="mb-3 h-2 overflow-hidden rounded-full bg-mist"><div className="h-full rounded-full bg-gradient-to-r from-brand to-glow" style={{ width: `${tasks.length ? (done / tasks.length) * 100 : 0}%` }} /></div>
            <div>{tasks.map((t) => <TaskRow key={t.id} id={t.id} label={t.label} done={Boolean(t.done_at)} />)}</div>
            {open && <AddTask caseId={c.id} />}
          </Card>
          <Card title="Files for the client">
            {files.length === 0 ? <p className="text-[14px] text-muted">Nothing shared yet.</p> : (
              <ul className="mb-3 divide-y divide-line">{files.map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-3 py-2 text-[14px]"><span className="min-w-0 truncate font-semibold">{f.title}<span className="ml-2 text-[12px] font-normal text-faint">{when(f.created_at)}</span></span>
                  <a className="shrink-0 text-[13px] font-semibold text-brand" href={`/api/pro/file/deliverable/${f.id}`}>Download</a></li>))}</ul>
            )}
            {open && <DeliverableForm caseId={c.id} />}
          </Card>
          <Card title="Quotes & invoices">
            {quotes.length > 0 && (
              <ul className="mb-4 divide-y divide-line">{quotes.map((q) => (
                <li key={q.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <span className="min-w-0"><span className="block truncate text-[14px] font-semibold">{q.number} · {q.title}</span><span className="text-[12.5px] text-faint">{inr(q.amount)}{q.gst_percent ? ` + ${q.gst_percent}% GST` : ""} · {when(q.created_at)}</span></span>
                  <span className="flex items-center gap-2"><Pill tone={q.status === "paid" ? "ok" : q.status === "declined" ? "sale" : "brand"}>{QUOTE_LABEL[q.status as QuoteStatus]}</Pill><QuoteStatusButtons id={q.id} status={q.status} /></span></li>))}</ul>
            )}
            {open && <QuoteForm caseId={c.id} defaultTitle={c.title} />}
          </Card>
        </div>
        <div className="space-y-4">
          <Card title="Case details">{open ? <CaseEditor c={c} stages={stages} /> : <p className="text-[14px] text-muted">{c.notes || "No notes."}</p>}</Card>
          {open && <Card title="Finish"><CloseCase id={c.id} /><div className="mt-4 border-t border-line pt-4"><ReleaseCase id={c.id} /></div></Card>}
          {next.length > 0 && (
            <Card title="Who works with you">
              <p className="mb-3 text-[13px] text-muted">Your client may need these next. Suggest one and Sky checks with the client before opening an enquiry.</p>
              <ul className="space-y-2">{next.map((n) => <li key={n.to_type} className="rounded-xl bg-mist/60 px-3 py-2 text-[13.5px]"><span className="font-semibold">{n.label}</span><span className="block text-[12.5px] text-muted">{n.note}</span></li>)}</ul>
              {open && <div className="mt-4"><SuggestForm caseId={c.id} options={next.map((n) => ({ to_type: n.to_type, label: n.label }))} cats={cats} /></div>}
              {refs.length > 0 && <ul className="mt-3 text-[12.5px] text-muted">{refs.map((r) => <li key={r.id}>Suggested {r.to_type.replace(/_/g, " ")} · {r.status.replace(/_/g, " ")}</li>)}</ul>}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
