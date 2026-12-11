import type { Metadata } from "next";
import { query } from "@/lib/db";
import { addQuestionAction, createPostFromQuestionAction, setQuestionStatusAction } from "@/features/seo/actions";
import { Box, Btn, F, inputCls } from "@/features/seo/components/AdminBits";

export const metadata: Metadata = { title: "Question bank" };

export default async function Questions({ searchParams }: { searchParams: Promise<{ topic?: string; status?: string; q?: string }> }) {
  const sp = await searchParams;
  const rows = await query<{ id: number; question: string; topic: string; intent: string; priority: number; source: string; status: string; post_id: number | null }>(
    "SELECT id, question, topic, intent, priority, source, status, post_id FROM sky_seo_questions WHERE (? = '' OR topic = ?) AND (? = '' OR status = ?) AND (? = '' OR question LIKE ?) ORDER BY priority DESC, id LIMIT 300",
    [sp.topic ?? "", sp.topic ?? "", sp.status ?? "open", sp.status ?? "open", sp.q ?? "", `%${sp.q ?? ""}%`],
  );
  const topics = await query<{ topic: string; n: number }>("SELECT topic, COUNT(*) AS n FROM sky_seo_questions GROUP BY topic ORDER BY n DESC");
  return (
    <>
      <Box title="Intent worksheet: what are people asking?">
        <form className="flex flex-wrap items-end gap-2" action="/admin/seo/questions">
          <F label="Search"><input name="q" defaultValue={sp.q} className={inputCls} /></F>
          <F label="Topic"><select name="topic" defaultValue={sp.topic ?? ""} className={inputCls}><option value="">All</option>{topics.map((t) => <option key={t.topic} value={t.topic}>{t.topic} ({t.n})</option>)}</select></F>
          <F label="Status"><select name="status" defaultValue={sp.status ?? "open"} className={inputCls}>{["open", "drafted", "answered", "skipped"].map((s) => <option key={s}>{s}</option>)}</select></F>
          <Btn tone="line">Filter</Btn>
        </form>
        <form action={addQuestionAction} className="mt-4 flex flex-wrap items-end gap-2 border-t border-line pt-4">
          <F label="Add a question" className="min-w-72 flex-1"><input name="question" required minLength={6} className={inputCls} placeholder="How to get a GST number for a home bakery?" /></F>
          <F label="Topic"><input name="topic" defaultValue="Getting started" className={inputCls} /></F>
          <F label="Priority"><select name="priority" defaultValue="3" className={inputCls}>{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></F>
          <Btn>Add</Btn>
        </form>
      </Box>
      <Box title={`${rows.length} questions`}>
        <ul className="divide-y divide-line">{rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[14px]">
            <span><span className="font-medium">{r.question}</span> <span className="text-[12px] text-muted">· {r.topic} · {r.intent} · P{r.priority} · {r.source}</span></span>
            <span className="flex items-center gap-2">
              {r.status === "open" && <form action={createPostFromQuestionAction}><input type="hidden" name="id" value={r.id} /><Btn tone="dark">Create post</Btn></form>}
              {r.post_id && <a className="text-[12px] text-brand" href={`/admin/seo/content/${r.post_id}`}>Draft</a>}
              <form action={setQuestionStatusAction} className="flex gap-1"><input type="hidden" name="id" value={r.id} /><select name="status" defaultValue={r.status} className="rounded-lg border border-line px-2 py-1 text-[12px]">{["open", "drafted", "answered", "skipped"].map((s) => <option key={s}>{s}</option>)}</select><Btn tone="line">Set</Btn></form>
            </span>
          </li>))}</ul>
      </Box>
    </>
  );
}
