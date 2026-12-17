import Link from "next/link";
import { notFound } from "next/navigation";
import { Ban, CheckCircle2, Clock, KeyRound, Link2, LockKeyhole, MailPlus, ShieldAlert, Trash2 } from "lucide-react";
import { query } from "@/lib/db";
import { env } from "@/lib/env";
import { can, requirePermission } from "@/features/admin/access";
import { listAudit } from "@/features/admin/audit";
import { ADMIN_MODULES, ALL_PERMS, type Action, type PermSet } from "@/features/admin/modules";
import { getStaffAccess, loadAccessFor, mergePerms, type RawPerm } from "@/features/admin/rbac";
import { getStaff, listRoles, staffLogins, staffStats } from "@/features/admin/staff/queries";
import {
  deleteStaff, forcePasswordReset, reactivateStaff, reissueInvite, saveStaffOverrides, setStaffPassword, setStaffRole, suspendStaff, updateStaffProfile,
} from "@/features/admin/staff/actions";
import { LinkTabs, PageHeader, Panel, StatCard, Table, td, th } from "@/features/admin/components/AdminUI";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { OverrideMatrix, type Tri } from "@/features/admin/components/PermMatrix";
import { CopyBox } from "@/features/admin/components/CopyBox";
import { staffSetupLink } from "@/features/admin/staff/invite";
import { AuditTable } from "@/features/admin/components/AuditTable";
import { Avatar, Badge } from "@/components/ui/Bits";
import { Field, Input, Select, Textarea } from "@/components/ui/Form";
import { formatDate, timeAgo } from "@/lib/format";
import { maskEmail, maskPhone } from "@/features/users360/roles";
import { audit as writeAudit } from "@/features/admin/audit";

export const metadata = { title: "Staff member" };
const TONE = { active: "ok", suspended: "sale", invited: "warn" } as const;
const REASON: Record<string, string> = { ok: "Signed in", bad_password: "Wrong password", unknown_user: "Unknown user", suspended: "Blocked: suspended", invite_pending: "Blocked: invite not accepted", inactive: "Blocked: account inactive", invite_accepted: "Accepted invite" };

export default async function StaffDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("staff", "view");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const uid = Number(id);
  const d = Number.isFinite(uid) ? await getStaff(uid) : null;
  if (!d) notFound();
  const { staff: t, overrides } = d;
  const me = (await getStaffAccess())!;
  const canEdit = await can("staff", "edit");
  const self = t.user_id === me.uid;
  const lockedWhy = self ? "This is you — you can't change your own access." : t.is_owner && !me.isOwner ? "Only an Owner can change an Owner." : t.is_all && !me.isAll ? "Only a Super admin or Owner can change someone with full access." : null;
  const editable = canEdit && !lockedWhy;
  const tab = ["access", "profile", "logins", "audit"].includes(sp.tab ?? "") ? (sp.tab as string) : "access";

  const [roles, stats] = await Promise.all([listRoles(), staffStats(uid)]);
  const target = await loadAccessFor(uid, { name: t.name, email: t.email });
  const grantable: Record<string, PermSet> = Object.fromEntries(ADMIN_MODULES.map((m) => [m.key, me.isOwner || me.isAll ? { ...ALL_PERMS } : { ...me.perms[m.key]! }]));
  const rolePermsRaw = t.role_id ? await query<RawPerm>("SELECT module, can_view, can_edit, can_delete, can_export FROM sky_admin_role_perms WHERE role_id = ?", [t.role_id]) : [];
  const roleOnly = mergePerms({ isAll: t.is_all === 1, isOwner: false, rolePerms: rolePermsRaw, overrides: [] });
  const ovMap: Record<string, Record<Action, Tri>> = {};
  for (const o of overrides) ovMap[o.module] = { view: o.can_view as Tri, edit: o.can_edit as Tri, delete: o.can_delete as Tri, export: o.can_export as Tri };
  const viewable = ADMIN_MODULES.filter((m) => target.perms[m.key]?.view).length;
  const editableMods = ADMIN_MODULES.filter((m) => target.perms[m.key]?.edit).length;

  const reveal = sp.reveal === "1" && (await can("staff", "export"));
  if (reveal) await writeAudit({ action: "staff.pii_reveal", module: "staff", targetType: "staff", targetId: uid, detail: "Showed full e-mail and mobile" });
  const base = `/admin/staff/${uid}`;
  const tabs = [
    { key: "access", label: "Access", href: `${base}?tab=access` },
    { key: "profile", label: "Profile", href: `${base}?tab=profile` },
    { key: "logins", label: "Sign-ins", href: `${base}?tab=logins`, count: stats.logins },
    { key: "audit", label: "Activity", href: `${base}?tab=audit`, count: stats.actions },
    { key: "org", label: "Position & hours", href: "/admin/positions?tab=people" },
  ];

  const invite = sp.invite ? staffSetupLink(sp.invite) : null;

  return (
    <div>
      <PageHeader
        eyebrow="Staff"
        title={t.name || t.email}
        description={`${t.is_owner ? "Owner" : (t.role_name ?? "No role")} · ${reveal ? t.email : maskEmail(t.email)}${t.mobile ? ` · ${reveal ? t.mobile : maskPhone(t.mobile)}` : ""}`}
        actions={<span className="flex flex-wrap gap-2">{!reveal && (await can("staff", "export")) && <Link href={`${base}?reveal=1`} className="inline-flex h-10 items-center rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink">Show full details (logged)</Link>}<Link href="/admin/staff" className="inline-flex h-10 items-center rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink">All staff</Link></span>}
      />

      {invite && (
        <div className="mb-4 rounded-2xl border border-brand/30 bg-brand-50 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold"><Link2 className="size-4 text-brand" /> Invite link for {t.name}</p>
          <p className="mt-1 text-[13px] text-muted">{sp.mailed ? "We also e-mailed it to them. " : "E-mail isn't set up, so send it to them yourself. "}It works once (30 minutes for a reset link, 7 days for a first invite). Anyone holding it can set this person's password, so send it privately. Make a new one if it is lost.</p>
          <CopyBox value={invite} />
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-white p-4">
        <Avatar name={t.name || t.email} size={48} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={TONE[t.status]}>{t.status}</Badge>
            {t.is_owner ? <Badge tone="dark"><LockKeyhole className="size-3" /> Owner</Badge> : null}
            {t.must_reset ? <Badge tone="warn">must change password</Badge> : null}
            {self && <Badge tone="brand">you</Badge>}
          </div>
          <p className="mt-1 text-[12px] text-muted">
            Last sign-in {t.last_login_at ? `${timeAgo(t.last_login_at)}${t.last_login_ip ? ` from ${t.last_login_ip}` : ""}` : "never"} · Added {formatDate(t.created_at)}
            {t.status === "suspended" && t.suspended_reason ? ` · Suspended: ${t.suspended_reason}` : ""}
          </p>
        </div>
        {editable && (
          <div className="flex flex-wrap items-center gap-1.5">
            {t.status === "suspended" ? (
              <ActionForm action={reactivateStaff}><input type="hidden" name="uid" value={uid} /><SubmitButton variant="ok" size="sm"><CheckCircle2 className="size-3.5" /> Reactivate</SubmitButton></ActionForm>
            ) : (
              <ActionForm action={suspendStaff} className="flex items-center gap-1.5">
                <input type="hidden" name="uid" value={uid} />
                <input name="reason" placeholder="Reason (optional)" className="hidden h-8 w-40 rounded-full border border-line bg-white px-3 text-[12px] sm:block" aria-label="Suspension reason" />
                <SubmitButton variant="danger" size="sm"><Ban className="size-3.5" /> Suspend</SubmitButton>
              </ActionForm>
            )}
            <ActionForm action={forcePasswordReset}><input type="hidden" name="uid" value={uid} /><SubmitButton variant="outline" size="sm" title="They must choose a new password at their next sign-in"><KeyRound className="size-3.5" /> Force reset</SubmitButton></ActionForm>
            {!self && <ActionForm action={reissueInvite}><input type="hidden" name="uid" value={uid} /><SubmitButton variant="outline" size="sm" title="Make a fresh one-time link to set a password (e-mailed to them when mail is set up)"><MailPlus className="size-3.5" /> Send invite / reset link</SubmitButton></ActionForm>}
          </div>
        )}
      </div>
      {lockedWhy && <p className="mb-4 flex items-center gap-2 rounded-xl border border-warn/30 bg-warn/5 px-3.5 py-2.5 text-[13px]"><ShieldAlert className="size-4 shrink-0 text-warn" /> {lockedWhy}</p>}

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Can see" value={target.isOwner || target.isAll ? "Everything" : `${viewable} modules`} hint={`of ${ADMIN_MODULES.length}`} />
        <StatCard label="Can change" value={target.isOwner || target.isAll ? "Everything" : `${editableMods} modules`} hint={`${overrides.length} exceptions`} tone="ok" />
        <StatCard label="Actions taken" value={stats.actions} hint={stats.last_action ? `last ${timeAgo(stats.last_action)}` : "none yet"} tone="dark" />
        <StatCard label="Failed sign-ins · 7d" value={stats.fails} hint={`${stats.logins} successful in total`} tone={stats.fails > 2 ? "sale" : "brand"} />
      </div>

      <LinkTabs items={tabs} active={tab} />

      {tab === "access" && (
        <div className="space-y-4">
          <Panel title="Role" action={<Link href="/admin/roles" className="text-[12px] font-semibold text-brand">Edit roles →</Link>}>
            <ActionForm action={setStaffRole} className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="uid" value={uid} />
              <Field label="Role" htmlFor="role" className="min-w-[220px] flex-1"><Select id="role" name="role_id" defaultValue={t.role_id ?? ""} disabled={!editable}>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></Field>
              {editable && <SubmitButton>Change role</SubmitButton>}
            </ActionForm>
          </Panel>
          {t.is_owner || t.is_all ? (
            <Panel title="Per-module access"><p className="text-sm text-muted">{t.is_owner ? "Owners" : "This role"} can see, change, delete and export everything — including modules added later.</p></Panel>
          ) : (
            <ActionForm action={saveStaffOverrides} className="space-y-3">
              <input type="hidden" name="uid" value={uid} />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">What can {t.name.split(" ")[0] || "they"} see, change, delete and export?</h2>
                {editable && <SubmitButton>Save exceptions</SubmitButton>}
              </div>
              <OverrideMatrix role={roleOnly} initial={ovMap} grantable={grantable} locked={!editable} />
            </ActionForm>
          )}
        </div>
      )}

      {tab === "profile" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Details">
            <ActionForm action={updateStaffProfile} className="space-y-3">
              <input type="hidden" name="uid" value={uid} />
              <Field label="Full name" htmlFor="p-name"><Input id="p-name" name="name" defaultValue={t.name} required disabled={!editable && !self} /></Field>
              <Field label="E-mail (sign-in)" htmlFor="p-email"><Input id="p-email" name="email" type="email" defaultValue={t.email} required disabled={!editable && !self} /></Field>
              <Field label="Mobile" htmlFor="p-mob"><Input id="p-mob" name="mobile" defaultValue={t.mobile ?? ""} disabled={!editable && !self} /></Field>
              <Field label="Job title" htmlFor="p-title"><Input id="p-title" name="job_title" defaultValue={t.job_title ?? ""} disabled={!editable && !self} /></Field>
              <Field label="Internal note" htmlFor="p-notes"><Textarea id="p-notes" name="notes" defaultValue={t.notes ?? ""} className="min-h-20" disabled={!editable && !self} /></Field>
              {(editable || (self && canEdit)) && <SubmitButton>Save details</SubmitButton>}
            </ActionForm>
          </Panel>
          {editable && (
            <div className="space-y-4">
              <Panel title="Set a new password">
                <ActionForm action={setStaffPassword} className="space-y-3" resetOnSuccess>
                  <input type="hidden" name="uid" value={uid} />
                  <Field label="New password" htmlFor="np" hint="8+ characters with letters and a number. Tell them in person."><Input id="np" name="password" type="text" autoComplete="new-password" minLength={8} /></Field>
                  <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="must_reset" value="1" defaultChecked className="size-4 accent-brand" /> Make them choose their own at next sign-in</label>
                  <SubmitButton variant="dark">Set password</SubmitButton>
                </ActionForm>
              </Panel>
              {!t.is_owner && (
                <Panel title="Remove this person">
                  <p className="mb-3 text-[13px] text-muted">Deleting removes their sign-in for good. Their past actions stay in the audit log. To keep the record and just stop access, suspend instead.</p>
                  <ActionForm action={deleteStaff}><input type="hidden" name="uid" value={uid} /><ConfirmButton confirmLabel="Click again to delete for good"><Trash2 className="size-3.5" /> Delete staff member</ConfirmButton></ActionForm>
                </Panel>
              )}
            </div>
          )}
        </div>
      )}

      {tab === "logins" && <Logins uid={uid} />}
      {tab === "audit" && <Trail uid={uid} />}
    </div>
  );
}

async function Logins({ uid }: { uid: number }) {
  const rows = await staffLogins(uid, 60);
  return rows.length === 0 ? (
    <Panel><p className="text-sm text-muted">No sign-ins recorded yet.</p></Panel>
  ) : (
    <Table head={<><th className={th}>When</th><th className={th}>Result</th><th className={th}>Address</th><th className={th}>Device</th></>}>
      {rows.map((r) => (
        <tr key={r.id}>
          <td className={td}><span title={formatDate(r.created_at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}>{timeAgo(r.created_at)}</span></td>
          <td className={td}><Badge tone={r.success ? "ok" : "sale"}>{REASON[r.reason ?? ""] ?? r.reason ?? (r.success ? "Signed in" : "Failed")}</Badge></td>
          <td className={`${td} font-mono text-[12px] text-muted`}>{r.ip ?? "—"}</td>
          <td className={`${td} max-w-[280px] truncate text-[12px] text-muted`} title={r.user_agent ?? ""}>{(r.user_agent ?? "").replace(/Mozilla\/5.0 /, "").slice(0, 70) || "—"}</td>
        </tr>
      ))}
    </Table>
  );
}

async function Trail({ uid }: { uid: number }) {
  const [by, on] = await Promise.all([listAudit({ staff: uid }, 1, 25), listAudit({ target: `staff:${uid}` }, 1, 15)]);
  return (
    <div className="space-y-4">
      <Panel title="What they did" action={<Link href={`/admin/audit?staff=${uid}`} className="text-[12px] font-semibold text-brand">Full log →</Link>} bodyClass="p-0">
        {by.rows.length ? <AuditTable rows={by.rows} compact /> : <p className="p-4 text-sm text-muted"><Clock className="mr-1 inline size-4" /> No admin changes by this person yet.</p>}
      </Panel>
      <Panel title="What was done to their account" bodyClass="p-0">
        {on.rows.length ? <AuditTable rows={on.rows} compact /> : <p className="p-4 text-sm text-muted">Nothing yet.</p>}
      </Panel>
    </div>
  );
}
