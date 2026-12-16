import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Play } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { timeAgo } from "@/lib/format";
import { enquiryCategories, getGuide, guideAnswers, guideQuestions, guideRecentRuns, guideVersions } from "@/features/ventures/admin-queries";
import { listPublished } from "@/features/ventures/queries";
import { DeleteGuideForm, GuideAnswerForm, GuideMeta, GuideQuestionForm, PublishGuideForm, RestoreForm } from "@/features/ventures/components/AdminForms";
import { parseJson, type EscRule } from "@/features/ventures/lib";

export const metadata = { title: "Edit guide" };

export default async function GuideEditPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("ventures", "view");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const g = await getGuide(id);
  if (!g) notFound();
  const [qs, ans, versions, runs, cats, ventures, canEdit, canDelete] = await Promise.all([
    guideQuestions(id), guideAnswers(id), guideVersions(id), guideRecentRuns(id), enquiryCategories(), listPublished({}),
    can("ventures", "edit"), can("ventures", "delete"),
  ]);
  const esc = parseJson<EscRule[]>(g.escalation, []).map((r) => [r.q, r.op, r.v, r.note].join(" | ")).join("\n");
  return (
    <div>
      <Link href="/admin/ventures?tab=guides" className="mb-3 inline-flex items-center gap-1 text-[13px] font-semibold text-muted hover:text-ink"><ArrowLeft className="size-3.5" /> All guides</Link>
      <PageHeader
        title={g.name}
        eyebrow={`Guided script · v${g.version}`}
        description="Agents read the words to say, fill the answers in, and the console checks them as they go. Save as a new version when you are happy; agents see the saved version."
        actions={<span className="flex items-center gap-2">{g.status === "draft" && <Badge tone="warn">Draft</Badge>}<Link href={`/admin/support/guide?g=${g.slug}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Play className="size-3.5" /> Try it</Link></span>}
      />
      {!canEdit ? <p className="text-[13.5px] text-muted">You can look but not change this guide.</p> : (
        <div className="space-y-5">
          <Panel title="Details and scripts"><GuideMeta g={g} esc={esc} cats={cats.map((c) => ({ value: c.cat_key, label: c.label }))} ventures={ventures.map((v) => ({ value: v.slug, label: v.name }))} /></Panel>
          <Panel title={`Questions (${qs.length})`} action={<span className="text-[12px] text-muted">Customer name, phone and city are always asked first</span>}>
            <div className="space-y-2">{qs.map((q) => <GuideQuestionForm key={q.id} guideId={id} q={q} />)}<GuideQuestionForm guideId={id} /></div>
          </Panel>
          <Panel title={`Answers, objections and warnings (${ans.length})`}>
            <div className="space-y-2">{ans.map((a) => <GuideAnswerForm key={a.id} guideId={id} a={a} />)}<GuideAnswerForm guideId={id} /></div>
          </Panel>
          <Panel title="Publish"><PublishGuideForm id={id} /></Panel>
          <Panel title="Earlier versions">
            {versions.length === 0 ? <p className="text-[13.5px] text-muted">Nothing saved yet.</p> : <ul className="divide-y divide-line">{versions.map((v) => <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[13.5px]"><span><strong>v{v.version}</strong> · {timeAgo(v.saved_at)}{v.note ? ` · ${v.note}` : ""}</span>{v.version !== g.version && <RestoreForm id={id} version={v.version} />}</li>)}</ul>}
          </Panel>
          <Panel title="Recent calls">
            {runs.length === 0 ? <p className="text-[13.5px] text-muted">Nobody has used this guide yet.</p> : <ul className="divide-y divide-line">{runs.map((r) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[13.5px]"><span>{r.customer_name || "Caller"} · {r.outcome} · {r.staff ?? "staff"} · {timeAgo(r.created_at)}</span><span className="text-muted">{r.helpful === 1 ? "Helpful" : r.helpful === 0 ? "Not helpful" : ""}{r.feedback ? ` - ${r.feedback}` : ""}</span></li>)}</ul>}
          </Panel>
          {canDelete && <DeleteGuideForm id={id} />}
        </div>
      )}
    </div>
  );
}
