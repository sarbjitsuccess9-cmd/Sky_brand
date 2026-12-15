import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { LinkTabs, PageHeader, Panel, Table, td, th } from "@/features/admin/components/AdminUI";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { one, query } from "@/lib/db";
import { timeAgo } from "@/lib/format";
import { loadOrg } from "@/features/staffv2/hierarchy";
import { listPositions } from "@/features/staffv2/hierarchy";
import { listLeaveAll } from "@/features/staffv2/queries-hours";
import { decideLeave } from "@/features/staffv2/actions-hours";
import { closeAccessReview, decideAccessItem, decideExport, deleteNotice, forceSignOut, openAccessReview, postNotice, resetTotpFor, saveOnboarding, saveTrainingModule, sealAuditNow } from "@/features/staffv2/actions-security";
import { verifyAudit } from "@/features/staffv2/seal";
import { area, Check, F, inp, sel } from "@/features/staffv2/components/ui";
import { maskEmail } from "@/features/users360/roles";

export const metadata = { title: "Staff HR & security" };
export const dynamic = "force-dynamic";
const TABS = [["onboarding", "Onboarding & KYC"], ["leave", "Leave & attendance"], ["training", "Training"], ["notices", "Notices"], ["reviews", "Access reviews"], ["security", "Security"]] as const;

export default async function StaffHrPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requirePermission("staff", "view");
  const sp = await searchParams;
  const tab = TABS.some((t) => t[0] === sp.tab) ? sp.tab! : "onboarding";
  const [canEdit, canExport] = await Promise.all([can("staff", "edit"), can("staff", "export")]);
  return (
    <div>
      <PageHeader title="Staff HR & security" description="Getting people started, keeping time and training on record, reviewing who can do what, and proving the trail was not altered." />
      <LinkTabs items={TABS.map(([k, l]) => ({ key: k, label: l, href: `/admin/staff-hr?tab=${k}` }))} active={tab} />
      {tab === "onboarding" && <Onboarding sp={sp} canEdit={canEdit} canExport={canExport} />}
      {tab === "leave" && <Leave canEdit={canEdit} uid={s.uid} />}
      {tab === "training" && <Training canEdit={canEdit} />}
      {tab === "notices" && <Notices canEdit={canEdit} />}
      {tab === "reviews" && <Reviews canEdit={canEdit} uid={s.uid} />}
      {tab === "security" && <Security canEdit={canEdit} canExport={canExport} uid={s.uid} />}
    </div>
  );
}

async function Onboarding({ sp, canEdit, canExport }: { sp: Record<string, string | undefined>; canEdit: boolean; canExport: boolean }) {
  const [staff, items] = await Promise.all([
    query<{ id: number; name: string; email: string }>("SELECT u.id, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS name, u.email FROM sky_staff_profiles p JOIN users u ON u.id = p.user_id WHERE p.status <> 'removed' ORDER BY name").catch(() => []),
    query<{ item_key: string; label: string; needs_doc: number; required: number }>("SELECT item_key, label, needs_doc, required FROM sky_onboarding_items WHERE is_active = 1 ORDER BY sort_order").catch(() => []),
  ]);
  const prog = await query<{ user_id: number; n: number }>("SELECT user_id, SUM(done) AS n FROM sky_staff_onboarding GROUP BY user_id").catch(() => []);
  const sel0 = Number(sp.u) || 0;
  const done = sel0 ? await query<{ item_key: string; done: number; note: string | null; doc_file: string | null; doc_name: string | null; done_at: string | null }>("SELECT item_key, done, note, doc_file, doc_name, done_at FROM sky_staff_onboarding WHERE user_id = ?", [sel0]).catch(() => []) : [];
  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <Panel title="People" bodyClass="p-2"><ul className="space-y-1">{staff.map((p) => { const n = Number(prog.find((x) => x.user_id === p.id)?.n ?? 0); return <li key={p.id}><Link href={`/admin/staff-hr?tab=onboarding&u=${p.id}`} className={`flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] hover:bg-mist ${p.id === sel0 ? "bg-mist" : ""}`}><span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span><Badge tone={n >= items.filter((i) => i.required).length ? "ok" : "warn"}>{n}/{items.length}</Badge></Link></li>; })}</ul></Panel>
      {!sel0 ? <EmptyState title="Pick someone" body="See which joining steps are done and attach their KYC papers." /> : (
        <div className="space-y-3">{items.map((i) => {
          const d = done.find((x) => x.item_key === i.item_key);
          return (
            <section key={i.item_key} className="rounded-2xl border border-line bg-white p-3 text-[13px]">
              <p className="flex flex-wrap items-center gap-2"><b className="flex-1">{i.label}</b>{i.required ? <Badge tone="muted">required</Badge> : null}<Badge tone={d?.done ? "ok" : "warn"}>{d?.done ? `done ${d.done_at ? timeAgo(d.done_at) : ""}` : "open"}</Badge></p>
              {d?.doc_file && <p className="mt-1 text-[12px]">{canExport ? <a className="font-semibold text-brand" href={`/admin/staff-hr/kyc?u=${sel0}&k=${i.item_key}`} target="_blank" rel="noreferrer">Open {d.doc_name ?? "document"}</a> : <span className="text-muted">A document is attached (needs export permission to open).</span>}</p>}
              {canEdit && (
                <ActionForm action={saveOnboarding} className="mt-2 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="user_id" value={sel0} /><input type="hidden" name="item_key" value={i.item_key} />
                  <input name="note" defaultValue={d?.note ?? ""} placeholder="Note" className={`${inp} min-w-0 flex-1`} aria-label="Note" />
                  {i.needs_doc ? <input type="file" name="doc" accept="application/pdf,image/jpeg,image/png" className="text-[12px]" aria-label="Document" /> : null}
                  <SubmitButton size="sm" variant="outline">{d?.done ? "Update" : "Mark done"}</SubmitButton>
                  {d?.done ? <SubmitButton name="done" value="0" size="sm" variant="ghost">Reopen</SubmitButton> : null}
                </ActionForm>
              )}
            </section>
          );
        })}</div>
      )}
    </div>
  );
}

async function Leave({ canEdit, uid }: { canEdit: boolean; uid: number }) {
  const org = await loadOrg();
  const leave = await listLeaveAll();
  const today = await query<{ id: number; name: string; first_in: string | null; hours: string | null }>(
    `SELECT u.id, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS name, (SELECT DATE_FORMAT(MIN(l.created_at),'%H:%i') FROM sky_staff_logins l WHERE l.user_id = u.id AND l.success = 1 AND DATE(l.created_at) = CURDATE()) AS first_in, NULL AS hours
     FROM sky_staff_profiles p JOIN users u ON u.id = p.user_id WHERE p.status = 'active' ORDER BY name`).catch(() => []);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Leave requests" bodyClass="space-y-2">
        {leave.length === 0 && <p className="text-[13px] text-muted">No leave requests yet.</p>}
        {leave.slice(0, 40).map((l) => {
          const target = [...org.nodes.values()].find((n) => n.name === l.name)?.uid ?? 0;
          const may = canEdit && l.status === "pending" && target !== uid && (org.nodes.get(uid)?.isOwner || org.isAbove(uid, target));
          return <div key={l.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-mist p-2.5 text-[13px]"><Badge tone={l.status === "approved" ? "ok" : l.status === "pending" ? "warn" : "muted"}>{l.status}</Badge><span className="flex-1"><b>{l.name}</b> · {l.kind} · {l.f} → {l.t}</span>{may && <ActionForm action={decideLeave} className="flex gap-1"><input type="hidden" name="id" value={l.id} /><SubmitButton name="decision" value="approve" size="sm" variant="ok">Approve</SubmitButton><SubmitButton name="decision" value="reject" size="sm" variant="danger">Decline</SubmitButton></ActionForm>}</div>;
        })}
      </Panel>
      <Panel title="Today's attendance" bodyClass="space-y-1.5 text-[13px]">
        {today.map((t) => <p key={t.id} className="flex items-center gap-2"><span className="flex-1">{t.name}</span>{t.first_in ? <Badge tone="ok">in at {t.first_in}</Badge> : <Badge tone="muted">not in yet</Badge>}</p>)}
        <p className="pt-2 text-[12px] text-muted">Weekly hours, holidays and the shift roster are on <Link href="/admin/staff-hours" className="font-semibold text-brand">Login hours</Link>. Sign-in discipline also feeds each person's score.</p>
      </Panel>
    </div>
  );
}

async function Training({ canEdit }: { canEdit: boolean }) {
  const mods = await query<{ id: number; title: string; body: string | null; quiz_json: string | null; pass_mark: number; required_for: string | null; is_active: number; passed: number; total: number }>(
    "SELECT m.id, m.title, m.body, m.quiz_json, m.pass_mark, m.required_for, m.is_active, (SELECT COUNT(*) FROM sky_training_records r WHERE r.module_id = m.id AND r.passed = 1) AS passed, (SELECT COUNT(*) FROM sky_staff_profiles WHERE status = 'active') AS total FROM sky_training_modules m ORDER BY m.id").catch(() => []);
  const quizText = (j: string | null) => { try { return (JSON.parse(j ?? "[]") as { q: string; options: string[]; answer: number }[]).map((q) => `${q.q} | ${q.options.join(" ; ")} | ${q.answer + 1}`).join("\n"); } catch { return ""; } };
  const form = (m?: (typeof mods)[number]) => (
    <ActionForm action={saveTrainingModule} className="space-y-3" resetOnSuccess={!m}>
      {m && <input type="hidden" name="id" value={m.id} />}
      <F label="Title"><input name="title" required defaultValue={m?.title} className={inp} /></F>
      <F label="Lesson"><textarea name="body" rows={4} defaultValue={m?.body ?? ""} className={area} /></F>
      <F label="Quiz" hint="One question per line:  Question? | option A ; option B ; option C | 2  (the number is the right option)"><textarea name="quiz" rows={3} defaultValue={quizText(m?.quiz_json ?? null)} className={`${area} font-mono text-[12px]`} /></F>
      <div className="grid gap-3 sm:grid-cols-2"><F label="Pass mark (%)"><input name="pass_mark" type="number" defaultValue={m?.pass_mark ?? 70} className={inp} /></F><F label="Required for positions (keys, comma separated)" hint="Empty = everyone"><input name="required_for" defaultValue={m?.required_for ?? ""} className={inp} /></F></div>
      {m && <Check name="inactive" label="Switched off" defaultChecked={!m.is_active} />}
      <SubmitButton size="sm">{m ? "Save module" : "Add module"}</SubmitButton>
    </ActionForm>
  );
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">{mods.map((m) => <Panel key={m.id} title={m.title} action={<Badge tone="ok">{m.passed}/{m.total} passed</Badge>}>{canEdit ? <details><summary className="cursor-pointer text-[13px] font-semibold text-brand marker:hidden">Edit</summary><div className="mt-3">{form(m)}</div></details> : <p className="text-[13px] text-muted">{m.body?.slice(0, 160)}</p>}</Panel>)}</div>
      {canEdit && <Panel title="New training module">{form()}</Panel>}
    </div>
  );
}

async function Notices({ canEdit }: { canEdit: boolean }) {
  const positions = await listPositions();
  const list = await query<{ id: number; title: string; body: string; pinned: number; position_ids: string | null; created_at: string; reads: number; total: number }>("SELECT n.id, n.title, n.body, n.pinned, n.position_ids, n.created_at, (SELECT COUNT(*) FROM sky_staff_notice_reads r WHERE r.notice_id = n.id) AS reads, (SELECT COUNT(*) FROM sky_staff_profiles WHERE status = 'active') AS total FROM sky_staff_notices n ORDER BY n.pinned DESC, n.id DESC LIMIT 30").catch(() => []);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="space-y-2">{list.length === 0 && <EmptyState title="No notices" body="Post one and it appears on the desk of everyone it is for, with read receipts." />}
        {list.map((n) => <div key={n.id} className="rounded-2xl border border-line bg-white p-3 text-[13px]"><p className="flex flex-wrap items-center gap-2"><b className="flex-1">{n.title}</b>{n.pinned ? <Badge tone="gold">pinned</Badge> : null}<Badge tone="muted">{n.reads} of {n.total} read</Badge></p><p className="mt-1 whitespace-pre-wrap text-muted">{n.body}</p>{canEdit && <ActionForm action={deleteNotice} className="mt-1"><input type="hidden" name="id" value={n.id} /><ConfirmButton>Remove</ConfirmButton></ActionForm>}</div>)}</div>
      {canEdit && <Panel title="Post a notice"><ActionForm action={postNotice} className="space-y-3" resetOnSuccess><F label="Title"><input name="title" required className={inp} /></F><F label="Message"><textarea name="body" required rows={4} className={area} /></F>
        <fieldset><legend className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-faint">For positions (none = everyone)</legend><div className="flex flex-wrap gap-x-4">{positions.map((p) => <Check key={p.id} name="position_ids" value={String(p.id)} label={p.name} />)}</div></fieldset>
        <F label="Show until"><input type="date" name="expires" className={inp} /></F><Check name="pinned" label="Pin to the top" /><div><SubmitButton>Post</SubmitButton></div></ActionForm></Panel>}
    </div>
  );
}

async function Reviews({ canEdit, uid }: { canEdit: boolean; uid: number }) {
  const reviews = await query<{ id: number; title: string; status: string; created_at: string; pending: number; total: number }>("SELECT r.id, r.title, r.status, r.created_at, (SELECT COUNT(*) FROM sky_access_review_items i WHERE i.review_id = r.id AND i.decision = 'pending') AS pending, (SELECT COUNT(*) FROM sky_access_review_items i WHERE i.review_id = r.id) AS total FROM sky_access_reviews r ORDER BY r.id DESC LIMIT 6").catch(() => []);
  const open = reviews.find((r) => r.status === "open");
  const items = open ? await query<{ id: number; user_id: number; name: string; snapshot: string | null; decision: string; note: string | null }>("SELECT i.id, i.user_id, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS name, i.snapshot, i.decision, i.note FROM sky_access_review_items i JOIN users u ON u.id = i.user_id WHERE i.review_id = ? ORDER BY i.decision = 'pending' DESC, name", [open.id]) : [];
  return (
    <div className="space-y-4">
      <p className="text-[13px] text-muted">Every quarter, someone senior looks at each person's role, position and exceptions and decides: keep, reduce or revoke. The snapshot is frozen when the review opens.</p>
      {canEdit && !open && <ActionForm action={openAccessReview} className="flex flex-wrap items-end gap-2"><F label="Name this review"><input name="title" className={`${inp} w-64`} placeholder="Q1 access review" /></F><SubmitButton>Open a review</SubmitButton></ActionForm>}
      {open && <Panel title={`${open.title} — ${open.pending} of ${open.total} to decide`} action={canEdit ? <ActionForm action={closeAccessReview}><input type="hidden" name="id" value={open.id} /><SubmitButton size="sm" variant="dark">Close review</SubmitButton></ActionForm> : null} bodyClass="space-y-2">
        {items.map((i) => <div key={i.id} className="rounded-xl bg-mist p-3 text-[13px]"><p className="flex flex-wrap items-center gap-2"><b>{i.name}</b><Badge tone={i.decision === "pending" ? "warn" : i.decision === "keep" ? "ok" : "sale"}>{i.decision}</Badge></p><p className="text-[12px] text-muted">{i.snapshot}</p>
          {canEdit && i.user_id !== uid && <ActionForm action={decideAccessItem} className="mt-2 flex flex-wrap gap-2"><input type="hidden" name="id" value={i.id} /><input name="note" defaultValue={i.note ?? ""} placeholder="Note" className={`${inp} min-w-0 flex-1`} aria-label="Note" /><SubmitButton name="decision" value="keep" size="sm" variant="ok">Keep</SubmitButton><SubmitButton name="decision" value="reduce" size="sm" variant="outline">Reduce</SubmitButton><SubmitButton name="decision" value="revoke" size="sm" variant="danger">Revoke</SubmitButton></ActionForm>}</div>)}
      </Panel>}
      {reviews.filter((r) => r.status === "closed").map((r) => <p key={r.id} className="text-[13px] text-muted">Closed: <b>{r.title}</b> · {timeAgo(r.created_at)} · {r.total} people</p>)}
    </div>
  );
}

async function Security({ canEdit, canExport, uid }: { canEdit: boolean; canExport: boolean; uid: number }) {
  const org = await loadOrg();
  const seal = await verifyAudit();
  const [twofa, bg, exports, recent] = await Promise.all([
    query<{ user_id: number; enabled: number }>("SELECT user_id, enabled FROM sky_staff_totp").catch(() => []),
    query<{ id: number; name: string; reason: string; started_at: string; expires_at: string; ended_at: string | null }>("SELECT b.id, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS name, b.reason, b.started_at, b.expires_at, b.ended_at FROM sky_break_glass b JOIN users u ON u.id = b.user_id ORDER BY b.id DESC LIMIT 10").catch(() => []),
    query<{ id: number; by_name: string; kind: string; ref: string | null; reason: string; requested_by: number }>("SELECT e.id, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS by_name, e.kind, e.ref, e.reason, e.requested_by FROM sky_export_requests e JOIN users u ON u.id = e.requested_by WHERE e.status = 'pending' ORDER BY e.id DESC").catch(() => []),
    query<{ user_id: number; last_in: string | null; last_ip: string | null }>("SELECT user_id, MAX(created_at) AS last_in, SUBSTRING_INDEX(GROUP_CONCAT(ip ORDER BY id DESC), ',', 1) AS last_ip FROM sky_staff_logins WHERE success = 1 GROUP BY user_id").catch(() => []),
  ]);
  const needs2fa = await query<{ id: number }>("SELECT o.user_id AS id FROM sky_staff_org o JOIN sky_positions p ON p.id = o.position_id WHERE p.requires_2fa = 1").catch(() => []);
  void canExport;
  return (
    <div className="space-y-4">
      <Panel title="Audit trail tamper check" action={<ShieldCheck className={`size-4 ${seal.ok ? "text-ok" : "text-sale"}`} />} bodyClass="space-y-2 text-[13px]">
        {seal.ok ? <p className="rounded-xl bg-ok/10 px-3 py-2 font-semibold text-ok" data-testid="seal-ok">All {seal.sealedRows.toLocaleString("en-IN")} sealed entries match their seals ({seal.seals} seal{seal.seals === 1 ? "" : "s"}).</p> : <p className="rounded-xl bg-sale/10 px-3 py-2 font-semibold text-sale" data-testid="seal-bad">Tampering suspected. {seal.reason}</p>}
        <p className="text-muted">{seal.unsealed.toLocaleString("en-IN")} newer entries are not sealed yet. The scheduler seals every hour; each seal is chained to the one before, so changing or deleting an old entry shows up here.</p>
        {canEdit && <ActionForm action={sealAuditNow}><SubmitButton size="sm" variant="outline">Seal new entries now</SubmitButton></ActionForm>}
      </Panel>
      {exports.length > 0 && <Panel title="Downloads waiting for a second person" bodyClass="space-y-2">{exports.map((e) => <div key={e.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-mist p-2.5 text-[13px]"><span className="flex-1"><b>{e.by_name}</b>: {e.kind === "backup_download" ? `backup #${e.ref}` : "staff export"} — {e.reason}</span>{e.requested_by !== uid && <ActionForm action={decideExport} className="flex gap-1"><input type="hidden" name="id" value={e.id} /><SubmitButton name="decision" value="approve" size="sm" variant="ok">Approve</SubmitButton><SubmitButton name="decision" value="reject" size="sm" variant="danger">Decline</SubmitButton></ActionForm>}</div>)}</Panel>}
      <Panel title="Two-step sign-in and sessions" bodyClass="p-0">
        <Table head={<><th className={th}>Person</th><th className={th}>E-mail</th><th className={th}>Two-step</th><th className={th}>Last sign-in</th><th className={th}></th></>}>
          {[...org.nodes.values()].filter((n) => n.active).map((n) => {
            const on = twofa.find((t) => t.user_id === n.uid)?.enabled === 1;
            const req = needs2fa.some((x) => x.id === n.uid) || n.isOwner;
            const li = recent.find((r) => r.user_id === n.uid);
            return <tr key={n.uid}><td className={td}><b>{n.name}</b><span className="block text-[12px] text-muted">{n.positionName ?? "—"}</span></td><td className={`${td} text-[12px] text-muted`}>{maskEmail(n.email)}</td><td className={td}><Badge tone={on ? "ok" : req ? "warn" : "muted"}>{on ? "on" : req ? "required, not set" : "off"}</Badge></td><td className={`${td} text-[12px]`}>{li?.last_in ? `${timeAgo(li.last_in)} · ${li.last_ip ?? ""}` : "never"}</td>
              <td className={td}>{canEdit && n.uid !== uid && <span className="flex flex-wrap gap-2">{on && <ActionForm action={resetTotpFor}><input type="hidden" name="user_id" value={n.uid} /><ConfirmButton>Reset two-step</ConfirmButton></ActionForm>}<ActionForm action={forceSignOut}><input type="hidden" name="user_id" value={n.uid} /><ConfirmButton>Sign out everywhere</ConfirmButton></ActionForm></span>}</td></tr>;
          })}
        </Table>
      </Panel>
      <Panel title="Emergency access log" bodyClass="space-y-1.5 text-[13px]">
        {bg.length === 0 && <p className="text-muted">Never used.</p>}
        {bg.map((b) => <p key={b.id}><Badge tone={b.ended_at || new Date(b.expires_at) < new Date() ? "muted" : "sale"}>{b.ended_at || new Date(b.expires_at) < new Date() ? "ended" : "active"}</Badge> <b>{b.name}</b> · {timeAgo(b.started_at)} — {b.reason}</p>)}
      </Panel>
      {(await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_audit_log WHERE action IN ('staff.pii_reveal')").catch(() => null))?.n ? <p className="text-[12px] text-muted">Every reveal of a masked detail is in the audit trail as <code>staff.pii_reveal</code>.</p> : null}
    </div>
  );
}
