import Link from "next/link";
import { notFound } from "next/navigation";
import { can, requirePermission } from "@/features/admin/access";
import { getStaffAccess } from "@/features/admin/rbac";
import { ADMIN_MODULES, ALL_PERMS, type PermSet } from "@/features/admin/modules";
import { getRole } from "@/features/admin/staff/queries";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { RoleEditor, allPerms, emptyPerms } from "@/features/admin/components/RoleEditor";
import { Avatar } from "@/components/ui/Bits";
import { LANDING_CHOICES, listPanels, roleMeta } from "@/features/admin/roles/service";
import { RoleMetaForm, SaveAsTemplateForm } from "@/features/admin/roles/components/RoleForms";
import { RolesTabs } from "@/features/admin/roles/components/RolesTabs";

export const metadata = { title: "Edit role" };

export default async function RolePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("staff", "view");
  const { id } = await params;
  const d = Number.isFinite(Number(id)) ? await getRole(Number(id)) : null;
  if (!d) notFound();
  const [me, canEdit, meta, panels] = await Promise.all([getStaffAccess(), can("staff", "edit"), roleMeta(d.role.id), listPanels()]);
  const perms = d.role.is_all ? allPerms() : emptyPerms();
  if (!d.role.is_all) for (const p of d.perms) if (perms[p.module]) perms[p.module] = { view: !!p.can_view, edit: !!p.can_edit, delete: !!p.can_delete, export: !!p.can_export };
  const grantable: Record<string, PermSet> = Object.fromEntries(ADMIN_MODULES.map((m) => [m.key, me!.isOwner || me!.isAll ? { ...ALL_PERMS } : { ...me!.perms[m.key]! }]));
  return (
    <div>
      <PageHeader eyebrow="Role" title={d.role.name} description={d.role.description ?? undefined} actions={<Link href="/admin/roles" className="inline-flex h-10 items-center rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink">All roles</Link>} />
      <RolesTabs active="roles" />
      <RoleEditor role={d.role} perms={perms} grantable={grantable} canEdit={canEdit} />
      {canEdit && d.role.role_key !== "owner" && (
        <Panel title="Experience: landing page, scope and menu" className="mt-4">
          <RoleMetaForm roleId={d.role.id} landing={meta?.landing_route ?? null} scope={meta?.scope_kind ?? "none"} panelId={meta?.panel_id ?? null} landings={LANDING_CHOICES} panels={panels.filter((x) => x.is_active).map((x) => ({ id: x.id, label: x.label }))} />
          {!d.role.is_all && <div className="mt-4 border-t border-line pt-4"><SaveAsTemplateForm roleId={d.role.id} name={d.role.name} /></div>}
        </Panel>
      )}
      <Panel title={`People with this role (${d.staff.length})`} className="mt-4" bodyClass="p-0">
        {d.staff.length === 0 ? <p className="p-4 text-sm text-muted">Nobody yet.</p> : (
          <ul className="divide-y divide-line">
            {d.staff.map((s) => (
              <li key={s.user_id}><Link href={`/admin/staff/${s.user_id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-mist/60"><Avatar name={s.name || s.email} size={30} /><span className="min-w-0"><span className="block truncate text-[13px] font-semibold">{s.name}</span><span className="block truncate text-[12px] text-muted">{s.email}</span></span></Link></li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
