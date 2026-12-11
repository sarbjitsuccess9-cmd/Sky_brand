import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { query } from "@/lib/db";
import { getPage } from "@/features/seo/queries";
import { savePageAction } from "@/features/seo/actions";
import { Box, Btn, F, inputCls } from "@/features/seo/components/AdminBits";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Edit page" };

export default async function EditPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const p = await getPage(slug, true);
  if (!p) notFound();
  const versions = await query<{ version: number; saved_at: string; note: string | null }>("SELECT version, saved_at, note FROM sky_page_versions WHERE page_id = ? ORDER BY version DESC LIMIT 20", [p.id]);
  return (
    <Box title={`${p.title} (version ${p.version})`}>
      {sp.saved && <p className="mb-3 rounded-xl bg-ok/10 p-3 text-[13px] text-ok">Saved.</p>}
      {sp.error && <p className="mb-3 rounded-xl bg-sale/10 p-3 text-[13px] text-sale">Sections JSON is invalid: each item needs id (a-z, 0-9, -), heading and body.</p>}
      <form action={savePageAction} className="grid gap-3">
        <input type="hidden" name="slug" value={p.slug} />
        <div className="grid gap-3 md:grid-cols-3">
          <F label="Title"><input name="title" defaultValue={p.title} className={inputCls} /></F>
          <F label="Status"><select name="status" defaultValue={p.status} className={inputCls}><option>published</option><option>draft</option></select></F>
          <F label="Effective date"><input type="date" name="effective_date" defaultValue={p.effective_date?.slice(0, 10) ?? ""} className={inputCls} /></F>
        </div>
        <F label="Description"><input name="description" defaultValue={p.description ?? ""} className={inputCls} /></F>
        <F label="Sections (JSON: [{id, heading, body (markdown-lite), href?, tag?}]; tokens {{company}} {{support_email}} {{grievance_email}} {{grievance_name}} {{site}})"><textarea name="sections" rows={24} defaultValue={JSON.stringify(p.sections, null, 2)} className={`${inputCls} font-mono text-[12px]`} /></F>
        <F label="Admin notes (never shown publicly)"><textarea name="admin_notes" rows={3} defaultValue={p.admin_notes ?? ""} className={inputCls} /></F>
        <F label="Version note"><input name="note" className={inputCls} placeholder="What changed?" /></F>
        <div><Btn>Save as new version</Btn></div>
      </form>
      <p className="mt-4 text-[12px] font-semibold">History</p>
      <ul className="text-[12px] text-muted">{versions.map((v) => <li key={v.version}>v{v.version} · {formatDate(v.saved_at)} · {v.note ?? ""}</li>)}</ul>
    </Box>
  );
}
