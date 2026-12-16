import { ActionForm, Badge, ConfirmButton, Empty, Field, Money, Panel, SubmitButton, Table, inputCls, selectCls, td, th } from "../components/kit";
import { closePreview, closes } from "../close";
import { getSettings } from "../core";
import { closeYearAction, lockDateAction, reopenYearAction } from "../actions";
import { currentFy, fmtDate, fyLabel, fyOptions } from "../types";
import type { Ctx } from "./ctx";

export async function Close({ a }: Ctx) {
  const [rows, s] = await Promise.all([closes(a.owner), getSettings(a.owner)]);
  const closed = new Set(rows.filter((r) => r.status === "closed").map((r) => r.fy));
  const open = fyOptions(5).filter((y) => !closed.has(y) && y < currentFy() + 0);
  const target = open[open.length - 1] ?? currentFy() - 1;
  const prev = await closePreview(a.owner, target);
  return (
    <>
      <Panel title="Close a financial year" className="mb-4">
        <p className="mb-3 text-[13px] text-muted">Closing moves the year&apos;s profit or loss into retained earnings, then locks the books up to 31 March so old numbers can&apos;t change by accident. You can reopen the latest closed year if you must.</p>
        {open.length === 0 ? <Empty title="Nothing to close yet" body="A year can be closed once it has ended." /> : (
          <ActionForm action={closeYearAction} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-[200px_minmax(0,1fr)]">
              <Field label="Year to close"><select name="fy" defaultValue={String(target)} className={selectCls}>{[...open].sort((x, y) => x - y).map((y) => <option key={y} value={y}>{fyLabel(y)}</option>)}</select></Field>
              <Field label="Note (optional)"><input name="note" maxLength={200} className={inputCls} /></Field>
            </div>
            <p className="rounded-xl bg-mist px-3 py-2 text-[13px]">{fyLabel(target)}: {prev.net >= 0 ? "profit" : "loss"} of <b><Money v={Math.abs(prev.net)} dp={2} /></b> across {prev.rows.length} income &amp; expense account(s) will move to retained earnings.</p>
            <SubmitButton variant="dark">Close the year</SubmitButton>
          </ActionForm>
        )}
      </Panel>
      {rows.length > 0 && (
        <Table head={<><th className={th}>Year</th><th className={th}>Status</th><th className={`${th} text-right`}>Net profit</th><th className={th}>By</th><th className={th}></th></>} className="mb-4">
          {rows.map((r, i) => <tr key={r.fy}><td className={td}>{fyLabel(r.fy)}</td><td className={td}><Badge tone={r.status === "closed" ? "ok" : "muted"}>{r.status}</Badge></td><td className={`${td} text-right`}><Money v={r.net_profit} signed /></td><td className={td}>{r.closed_by} · {fmtDate(r.closed_at)}</td><td className={td}>{r.status === "closed" && i === 0 && a.perms.delete && <ActionForm action={reopenYearAction}><input type="hidden" name="fy" value={r.fy} /><ConfirmButton confirmLabel="Reopen year?">Reopen</ConfirmButton></ActionForm>}</td></tr>)}
        </Table>
      )}
      <Panel title="Lock date">
        <ActionForm action={lockDateAction} className="flex flex-wrap items-end gap-2">
          <Field label="Nothing can be posted on or before"><input type="date" name="lockDate" defaultValue={s.lock_date ?? ""} className={inputCls} /></Field><SubmitButton variant="outline">Save lock date</SubmitButton>
        </ActionForm>
        <p className="mt-2 text-[12px] text-muted">Currently {s.lock_date ? `locked up to ${fmtDate(s.lock_date)}` : "open for any date"}. Clear it to unlock.</p>
      </Panel>
    </>
  );
}
