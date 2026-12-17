import { KeyRound, ShieldAlert } from "lucide-react";
import { requireRole } from "@/lib/session";
import { one } from "@/lib/db";
import { getStaffAccess } from "@/features/admin/rbac";
import { ADMIN_MODULES, MODULE_GROUPS } from "@/features/admin/modules";
import { staffLogins } from "@/features/admin/staff/queries";
import { changeOwnPassword, updateOwnProfile } from "@/features/admin/staff/actions";
import { signOutEverywhereAction } from "@/features/auth/actions";
import { Button } from "@/components/ui/Button";
import { PageHeader, Panel, Table, td, th } from "@/features/admin/components/AdminUI";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { Badge } from "@/components/ui/Bits";
import { Field, Input } from "@/components/ui/Form";
import { timeAgo } from "@/lib/format";
import { totpEnabled } from "@/features/staffv2/totp";
import { TotpSetup } from "@/features/staffv2/components/TotpSetup";

export const metadata = { title: "My account" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireRole("admin", "/admin/account");
  const sp = await searchParams;
  const [a, logins, prof, hasTotp] = await Promise.all([
    getStaffAccess(),
    staffLogins(s.uid, 10),
    one<{ mobile: string | null }>("SELECT mobile FROM sky_staff_profiles WHERE user_id = ?", [s.uid]).catch(() => null),
    totpEnabled(s.uid).catch(() => false),
  ]);
  return (
    <div>
      <PageHeader title="My account" description={`${s.email} · ${a?.roleName ?? "Staff"}`} />
      {sp.twofa && !hasTotp && (
        <p className="mb-4 flex items-center gap-2 rounded-xl border border-warn/30 bg-warn/5 px-3.5 py-2.5 text-[13px]"><ShieldAlert className="size-4 shrink-0 text-warn" /> Two-step sign-in is required for your access level. Set it up below — nothing else in the console opens until it is on.</p>
      )}
      {(sp.reset || a?.mustReset) && (
        <p className="mb-4 flex items-center gap-2 rounded-xl border border-warn/30 bg-warn/5 px-3.5 py-2.5 text-[13px]"><ShieldAlert className="size-4 shrink-0 text-warn" /> An admin asked you to choose a new password before you carry on.</p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Change password" action={<KeyRound className="size-4 text-faint" />}>
          <ActionForm action={changeOwnPassword} className="space-y-3" resetOnSuccess>
            <Field label="Current password" htmlFor="cur"><Input id="cur" name="current" type="password" autoComplete="current-password" required /></Field>
            <Field label="New password" htmlFor="new" hint="12+ characters with letters and a number. Changing it signs you out of every other browser."><Input id="new" name="password" type="password" autoComplete="new-password" required minLength={12} /></Field>
            <Field label="New password again" htmlFor="conf"><Input id="conf" name="confirm" type="password" autoComplete="new-password" required minLength={12} /></Field>
            <SubmitButton>Change password</SubmitButton>
          </ActionForm>
        </Panel>
        <Panel title="Two-step sign-in" action={<ShieldAlert className="size-4 text-faint" />}>
          <TotpSetup enabled={hasTotp} />
        </Panel>
        <Panel title="Sessions">
          <p className="mb-3 text-[13px] text-muted">Signed in somewhere you no longer trust, or lost a laptop? This ends every sign-in of your account — in all browsers and devices, including this one — and you sign in again.</p>
          <form action={signOutEverywhereAction}><Button type="submit" variant="outline" size="sm">Sign out everywhere</Button></form>
        </Panel>
        <Panel title="My details">
          <ActionForm action={updateOwnProfile} className="space-y-3">
            <Field label="Name" htmlFor="me-name"><Input id="me-name" name="name" defaultValue={s.name} required /></Field>
            <Field label="Mobile" htmlFor="me-mob"><Input id="me-mob" name="mobile" defaultValue={prof?.mobile ?? ""} /></Field>
            <SubmitButton variant="dark">Save</SubmitButton>
          </ActionForm>
        </Panel>
      </div>
      {a && (
        <Panel title="What I can do" className="mt-4" bodyClass="space-y-3">
          {a.isOwner || a.isAll ? <p className="text-sm text-muted">You have full access to every module{a.isOwner ? " as an Owner" : ""}.</p> : (
            MODULE_GROUPS.map((g) => {
              const mods = ADMIN_MODULES.filter((m) => m.group === g && a.perms[m.key]?.view);
              if (!mods.length) return null;
              return (
                <div key={g}>
                  <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.16em] text-faint">{g}</p>
                  <ul className="flex flex-wrap gap-1.5">
                    {mods.map((m) => {
                      const p = a.perms[m.key]!;
                      return <li key={m.key}><Badge tone={p.edit ? "ok" : "muted"}>{m.label.split(",")[0]} · {[p.view && "see", p.edit && "change", p.delete && "delete", p.export && "export"].filter(Boolean).join(" / ")}</Badge></li>;
                    })}
                  </ul>
                </div>
              );
            })
          )}
        </Panel>
      )}
      <h2 className="mb-2 mt-6 text-sm font-semibold">My recent sign-ins</h2>
      <Table head={<><th className={th}>When</th><th className={th}>Result</th><th className={th}>Address</th></>}>
        {logins.map((l) => (
          <tr key={l.id}><td className={td}>{timeAgo(l.created_at)}</td><td className={td}><Badge tone={l.success ? "ok" : "sale"}>{l.success ? "Signed in" : (l.reason ?? "Failed")}</Badge></td><td className={`${td} font-mono text-[12px] text-muted`}>{l.ip ?? "—"}</td></tr>
        ))}
        {logins.length === 0 && <tr><td className={`${td} text-muted`} colSpan={3}>Nothing recorded yet.</td></tr>}
      </Table>
    </div>
  );
}
