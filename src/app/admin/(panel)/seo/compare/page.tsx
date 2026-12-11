import type { Metadata } from "next";
import { listCompetitors, listFacts } from "@/features/seo/queries";
import { saveCompetitorAction, saveFactAction } from "@/features/seo/actions";
import { Box, Btn, F, inputCls } from "@/features/seo/components/AdminBits";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Comparisons & facts" };

export default async function CompareAdmin() {
  const [comps, facts] = await Promise.all([listCompetitors(true), listFacts(0, false)]);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <Box><p className="text-[13px] text-muted">Every statement about another company needs a source and a verify-by date. <b>Pending</b> means not yet checked by a reviewer; the public page still labels all of it as public descriptions with a review date. Do not state competitors&apos; prices, and remove anything you cannot back up.</p></Box>
      {comps.map((c) => {
        const cf = facts.filter((f) => f.competitor_id === c.id);
        return (
          <Box key={c.id} title={`${c.name} (${c.status})`} right={<a href={`/compare/${c.slug}`} target="_blank" className="text-[13px] text-brand">View page</a>}>
            <form action={saveCompetitorAction} className="grid gap-3 md:grid-cols-2">
              <input type="hidden" name="id" value={c.id} />
              <F label="What it is"><textarea name="intro" rows={3} defaultValue={c.intro ?? ""} className={inputCls} /></F>
              <F label="How selling generally works"><textarea name="model_text" rows={3} defaultValue={c.model_text ?? ""} className={inputCls} /></F>
              <F label="Best for"><textarea name="best_for" rows={2} defaultValue={c.best_for ?? ""} className={inputCls} /></F>
              <F label="Where Sky differs (one per line; only things true of Sky Brand)"><textarea name="sky_better" rows={4} defaultValue={c.sky_better.join("\n")} className={inputCls} /></F>
              <F label="Status"><select name="status" defaultValue={c.status} className={inputCls}><option>published</option><option>draft</option></select></F>
              <div className="flex items-end"><Btn>Save</Btn></div>
            </form>
            <p className="mt-4 text-[12px] font-semibold">Fact ledger · last reviewed {formatDate(c.reviewed_on)}</p>
            <ul className="mt-2 space-y-2">{cf.map((f) => (
              <li key={f.id}><form action={saveFactAction} className="grid items-end gap-2 rounded-xl border border-line p-2 md:grid-cols-[2fr_1.4fr_110px_130px_auto]">
                <input type="hidden" name="id" value={f.id} /><input type="hidden" name="competitor_id" value={c.id} /><input type="hidden" name="source_note" value={f.source_note ?? ""} />
                <F label="Claim"><input name="claim" defaultValue={f.claim} className={inputCls} /></F>
                <F label="Source URL"><input name="source_url" defaultValue={f.source_url ?? ""} className={inputCls} /></F>
                <F label="Status"><select name="status" defaultValue={f.status} className={inputCls}>{["pending", "verified", "disputed", "retired"].map((s) => <option key={s}>{s}</option>)}</select></F>
                <F label={f.verify_by < today ? "Verify by (OVERDUE)" : "Verify by"}><input type="date" name="verify_by" defaultValue={f.verify_by.slice(0, 10)} className={inputCls} /></F>
                <Btn tone="line">Save</Btn></form></li>))}</ul>
            <form action={saveFactAction} className="mt-3 grid items-end gap-2 md:grid-cols-[2fr_1.4fr_130px_auto]">
              <input type="hidden" name="competitor_id" value={c.id} /><input type="hidden" name="status" value="pending" />
              <F label="Add claim"><input name="claim" required className={inputCls} /></F><F label="Source URL"><input name="source_url" className={inputCls} /></F>
              <F label="Verify by"><input type="date" name="verify_by" required defaultValue={new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10)} className={inputCls} /></F><Btn>Add</Btn>
            </form>
          </Box>);
      })}
    </>
  );
}
