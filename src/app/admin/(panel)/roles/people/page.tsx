import Link from "next/link";
import { Badge } from "@/components/ui/Bits";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader, Panel, Table, td, th } from "@/features/admin/components/AdminUI";
import { query } from "@/lib/db";
import { listTeams, peopleWithRoles, personScopes, rolesWithMeta } from "@/features/admin/roles/service";
import { DeleteTeamForm, InviteForm, ScopeForm, TeamForm } from "@/features/admin/roles/components/RoleForms";
import { RolesTabs } from "@/features/admin/roles/components/RolesTabs";

export const metadata = { title: "People & invites" };

export default async function PeoplePage() {
  await requirePermission("staff", "view");
  const [people, roles, teams, canEdit, offices] = await Promise.all([
    peopleWithRoles(), rolesWithMeta(), listTeams(), can("staff", "edit"),
    query<{ id: number; name: string }>("SELECT id, name FROM sky_offices WHERE is_active = 1 ORDER BY name").catch(() => []),
  ]);
  const offOpt = offices.map((o) => ({ value: o.id, label: o.name }));
  const teamOpt = teams.map((t) => ({ value: t.id, label: t.name }));
  const scopes = new Map<number, Awaited<ReturnType<typeof personScopes>>>();
  for (const p of people) if (p.role_id && roles.find((r) => r.id === p.role_id)?.scope_kind !== "none") scopes.set(p.user_id, await personScopes(p.user_id));
  const assignable = roles.filter((r) => r.role_key !== "owner");
  return (
    <div>
      <PageHeader title="People & invites" description="Create a person straight into a role. They get a one-time link to choose their own password, then sign in and see only what the role allows." />
      <RolesTabs active="people" />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-4">
          <Table head={<><th className={th}>Person</th><th className={th}>Role</th><th className={th}>Status</th><th className={th}>Scope</th></>}>
            {people.map((p) => {
              const role = roles.find((r) => r.id === p.role_id);
              const kind = role?.scope_kind ?? "none";
              const mine = scopes.get(p.user_id) ?? [];
              return (
                <tr key={p.user_id}>
                  <td className={td}><Link href={`/admin/staff/${p.user_id}`} className="font-semibold hover:text-brand">{p.name || p.email}</Link><p className="text-[12px] text-muted">{p.email}</p></td>
                  <td className={td}>{p.role_name ?? "No role"}{p.template_name && <p className="text-[12px] text-muted">from {p.template_name}</p>}</td>
                  <td className={td}><Badge tone={p.status === "active" ? "ok" : p.status === "invited" ? "warn" : "sale"}>{p.status}</Badge></td>
                  <td className={td}>{kind === "none" || !role ? <span className="text-faint">Everything</span> : canEdit ? <ScopeForm uid={p.user_id} kind={kind as "office" | "city" | "team"} value={mine.find((m) => m.scope_kind === kind)?.scope_value ?? ""} offices={offOpt} teams={teamOpt} /> : p.scopes}</td>
                </tr>
              );
            })}
          </Table>
          <Panel title="Teams (for roles that work by team)">
            <ul className="mb-3 flex flex-wrap gap-2">{teams.map((t) => <li key={t.id} className="flex items-center gap-2 rounded-full bg-mist px-3 py-1 text-[13px]">{t.name} <span className="text-faint">{t.members}</span>{canEdit && <DeleteTeamForm id={t.id} />}</li>)}{!teams.length && <li className="text-[13px] text-muted">No teams yet.</li>}</ul>
            {canEdit && <TeamForm />}
          </Panel>
        </div>
        {canEdit && <Panel title="Invite a person" className="h-fit"><InviteForm roles={assignable.map((r) => ({ id: r.id, name: r.name, scope_kind: r.scope_kind }))} offices={offOpt} teams={teamOpt} /></Panel>}
      </div>
    </div>
  );
}
