import Link from "next/link";
import { Archive, Download, ShieldCheck } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { LinkTabs, PageHeader, Panel, Table, td, th } from "@/features/admin/components/AdminUI";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { query } from "@/lib/db";
import { timeAgo } from "@/lib/format";
import { CLASSES, EXCLUDED, previewRetention, signDownload } from "@/features/staffv2/retention";
import { backupNowAction, dryRunAction, deleteBackupAction, purgeNowAction, saveBackupSettings, saveRetentionClass } from "@/features/staffv2/actions-backups";
import { decideExport, requestExport } from "@/features/staffv2/actions-security";
import { allSettings } from "@/features/staffv2/settings";
import { Check, F, inp, sel } from "@/features/staffv2/components/ui";

export const metadata = { title: "Data retention & backups" };
export const dynamic = "force-dynamic";
const TABS = [["retention", "Clean-up"], ["backups", "Backups"], ["access", "Download approvals"]] as const;
const size = (n: number) => (n > 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export default async function BackupsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requirePermission("backups", "view");
  const sp = await searchParams;
  const tab = TABS.some((t) => t[0] === sp.tab) ? sp.tab! : "retention";
  const [canEdit, canDelete, canExport] = await Promise.all([can("backups", "edit"), can("backups", "delete"), can("backups", "export")]);
  return (
    <div>
      <PageHeader title="Data retention & backups" description="Tidy away data nobody needs, after taking a safe copy first. Legal, financial and audit records are never touched." />
      <LinkTabs items={TABS.map(([k, l]) => ({ key: k, label: l, href: `/admin/backups?tab=${k}` }))} active={tab} />
      {tab === "retention" && <Retention canEdit={canEdit} canDelete={canDelete} />}
      {tab === "backups" && <Backups uid={s.uid} canEdit={canEdit} canDelete={canDelete} canExport={canExport} />}
      {tab === "access" && <Access uid={s.uid} canEdit={canEdit} canExport={canExport} />}
    </div>
  );
}

async function Retention({ canEdit, canDelete }: { canEdit: boolean; canDelete: boolean }) {
  const preview = await previewRetention();
  const runs = await query<{ id: number; mode: string; trigger_kind: string; started_at: string; result: string | null; by_name: string | null }>("SELECT r.id, r.mode, r.trigger_kind, r.started_at, r.result, (SELECT TRIM(CONCAT(u.firstname,' ',u.lastname)) FROM users u WHERE u.id = r.by_staff) AS by_name FROM sky_retention_runs r ORDER BY r.id DESC LIMIT 8").catch(() => []);
  const total = preview.reduce((a, p) => a + p.rows, 0);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-white p-4 text-[13px]">
        <p className="min-w-0 flex-1"><b>{total.toLocaleString("en-IN")}</b> rows are older than their limit right now. A <b>dry run</b> counts them and changes nothing; a purge copies them to a backup file first, then removes them. The scheduler does it every night for classes that are switched on.</p>
        <ActionForm action={dryRunAction}><SubmitButton variant="outline">Run a dry run</SubmitButton></ActionForm>
        {canDelete && <ActionForm action={purgeNowAction}><ConfirmButton confirmLabel="Back up and purge everything listed?">Purge now</ConfirmButton></ActionForm>}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {CLASSES.map((c) => {
          const p = preview.find((x) => x.key === c.key)!;
          return (
            <Panel key={c.key} title={c.label} action={<Badge tone={p.enabled ? "ok" : "muted"}>{p.enabled ? "on" : "off"}</Badge>} bodyClass="space-y-3">
              <p className="text-[13px] text-muted">{c.description}</p>
              <ul className="space-y-0.5 text-[12px]">{p.tables.map((t) => <li key={t.table} className="flex gap-2"><code className="flex-1 truncate text-muted">{t.table}</code>{t.missing ? <span className="text-faint">not installed</span> : <span className="tabular-nums">{t.rows.toLocaleString("en-IN")} due{t.oldest ? ` · oldest ${String(t.oldest).slice(0, 10)}` : ""}</span>}</li>)}</ul>
              {canEdit && (
                <ActionForm action={saveRetentionClass} className="flex flex-wrap items-end gap-3">
                  <input type="hidden" name="class_key" value={c.key} />
                  <F label="Keep for (days)" className="w-28"><input name="days" type="number" min={7} defaultValue={p.days} className={inp} /></F>
                  <Check name="enabled" label="Clean up automatically" defaultChecked={p.enabled} />
                  <Check name="backup_first" label="Back up first" defaultChecked={p.backupFirst} />
                  <SubmitButton size="sm" variant="outline">Save</SubmitButton>
                </ActionForm>
              )}
            </Panel>
          );
        })}
      </div>
      <Panel title="Never purged" action={<ShieldCheck className="size-4 text-ok" />}>
        <ul className="grid gap-2 text-[13px] sm:grid-cols-2">{EXCLUDED.map((e) => <li key={e.label} className="rounded-xl bg-mist p-3"><b>{e.label}</b><span className="block text-[12px] text-muted">{e.why}</span></li>)}</ul>
      </Panel>
      <Panel title="Recent runs" bodyClass="space-y-1 text-[13px]">
        {runs.length === 0 && <p className="text-muted">No runs yet.</p>}
        {runs.map((r) => { let sum = ""; try { const o = JSON.parse(r.result ?? "{}") as Record<string, { rows: number; error?: string }>; sum = Object.entries(o).filter(([, v]) => v.rows || v.error).map(([k, v]) => `${k} ${v.error ? "failed" : v.rows}`).join(", "); } catch { /* */ } return <p key={r.id}><Badge tone={r.mode === "dry" ? "muted" : "warn"}>{r.mode === "dry" ? "dry run" : "purge"}</Badge> {timeAgo(r.started_at)} · {r.trigger_kind === "job" ? "scheduler" : r.by_name ?? "staff"}{sum ? ` · ${sum}` : " · nothing due"}</p>; })}
      </Panel>
    </div>
  );
}

async function Backups({ uid, canEdit, canDelete, canExport }: { uid: number; canEdit: boolean; canDelete: boolean; canExport: boolean }) {
  const st = await allSettings();
  const dual = st.dual_control === "1";
  const list = await query<{ id: number; class_key: string; kind: string; file_name: string; bytes: number; row_count: number; created_at: string; expires_at: string | null; deleted_at: string | null; downloads: number; sha256: string | null }>("SELECT id, class_key, kind, file_name, bytes, row_count, created_at, expires_at, deleted_at, downloads, sha256 FROM sky_backups ORDER BY id DESC LIMIT 60").catch(() => []);
  const approved = dual ? await query<{ ref: string }>("SELECT ref FROM sky_export_requests WHERE kind = 'backup_download' AND requested_by = ? AND status = 'approved' AND expires_at > NOW()", [uid]).catch(() => []) : [];
  return (
    <div className="space-y-4">
      {canEdit && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Back up a class now"><ActionForm action={backupNowAction} className="flex flex-wrap items-end gap-2"><F label="Data class" className="min-w-0 flex-1"><select name="class_key" className={sel}>{CLASSES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></F><SubmitButton>Create backup</SubmitButton></ActionForm></Panel>
          <Panel title="Backup rules"><ActionForm action={saveBackupSettings} className="flex flex-wrap items-end gap-3"><F label="Keep backup files (days)" className="w-44"><input name="backup_keep_days" type="number" min={7} defaultValue={st.backup_keep_days} className={inp} /></F><Check name="dual_control" label="A second person must approve each download" defaultChecked={dual} /><SubmitButton variant="outline" size="sm">Save</SubmitButton></ActionForm></Panel>
        </div>
      )}
      {list.length === 0 ? <EmptyState icon={<Archive className="size-5" />} title="No backups yet" body="One is made automatically before every purge, or create one above." /> : (
        <Table head={<><th className={th}>#</th><th className={th}>Class</th><th className={th}>Made</th><th className={th}>Size</th><th className={th}>Rows</th><th className={th}>Kept until</th><th className={th}></th></>}>
          {list.map((b) => (
            <tr key={b.id}><td className={`${td} tabular-nums`}>{b.id}</td><td className={td}>{CLASSES.find((c) => c.key === b.class_key)?.label ?? b.class_key}<span className="block text-[11px] text-muted">{b.kind === "pre_purge" ? "before a purge" : "manual"} · {b.downloads} download(s)</span></td>
              <td className={td}>{timeAgo(b.created_at)}</td><td className={td}>{size(Number(b.bytes))}</td><td className={td}>{b.row_count.toLocaleString("en-IN")}</td><td className={td}>{b.deleted_at ? <Badge tone="muted">file removed</Badge> : b.expires_at ? String(b.expires_at).slice(0, 10) : "—"}</td>
              <td className={td}>
                {!b.deleted_at && (
                  <span className="flex flex-wrap items-center gap-3 text-[12px] font-semibold">
                    {canExport && <Link href={`/admin/backups/${b.id}`} className="text-brand">View</Link>}
                    {canExport && (!dual || approved.some((a) => a.ref === String(b.id)))
                      ? <a href={`/admin/backups/download?t=${signDownload(b.id, uid)}`} className="inline-flex items-center gap-1 text-brand" data-testid={`dl-${b.id}`}><Download className="size-3.5" /> Download</a>
                      : canExport && dual ? <Link href={`/admin/backups?tab=access&ref=${b.id}`} className="text-warn">Ask to download</Link> : null}
                    {canDelete && <ActionForm action={deleteBackupAction}><input type="hidden" name="id" value={b.id} /><ConfirmButton>Delete file</ConfirmButton></ActionForm>}
                  </span>
                )}
              </td></tr>
          ))}
        </Table>
      )}
    </div>
  );
}

async function Access({ uid, canEdit, canExport }: { uid: number; canEdit: boolean; canExport: boolean }) {
  void canEdit;
  const rows = await query<{ id: number; kind: string; ref: string | null; reason: string; status: string; requested_by: number; by_name: string; created_at: string; expires_at: string | null }>("SELECT e.id, e.kind, e.ref, e.reason, e.status, e.requested_by, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS by_name, e.created_at, e.expires_at FROM sky_export_requests e JOIN users u ON u.id = e.requested_by ORDER BY e.id DESC LIMIT 40").catch(() => []);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <div className="space-y-2">
        {rows.length === 0 && <EmptyState title="No requests" body="When second-person approval is on, a download needs someone else to say yes." />}
        {rows.map((r) => (
          <div key={r.id} className="rounded-2xl border border-line bg-white p-3 text-[13px]">
            <p className="flex flex-wrap items-center gap-2"><Badge tone={r.status === "approved" ? "ok" : r.status === "pending" ? "warn" : "muted"}>{r.status}</Badge><b>{r.by_name}</b> wants {r.kind === "backup_download" ? `backup #${r.ref}` : "a staff export"}<span className="ml-auto text-muted">{timeAgo(r.created_at)}</span></p>
            <p className="text-muted">{r.reason}</p>
            {r.status === "pending" && canExport && r.requested_by !== uid && <ActionForm action={decideExport} className="mt-2 flex gap-2"><input type="hidden" name="id" value={r.id} /><SubmitButton name="decision" value="approve" size="sm" variant="ok">Approve for an hour</SubmitButton><SubmitButton name="decision" value="reject" size="sm" variant="danger">Decline</SubmitButton></ActionForm>}
          </div>
        ))}
      </div>
      {canExport && <Panel title="Ask for a download"><ActionForm action={requestExport} className="space-y-3" resetOnSuccess><input type="hidden" name="kind" value="backup_download" /><F label="Backup number"><input name="ref" inputMode="numeric" className={inp} required /></F><F label="Why do you need it?"><textarea name="reason" required rows={3} minLength={10} className="w-full rounded-lg border border-line px-2.5 py-2 text-[13px]" /></F><SubmitButton>Send for approval</SubmitButton></ActionForm></Panel>}
    </div>
  );
}
