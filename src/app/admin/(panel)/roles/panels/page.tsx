import { can, requirePermission } from "@/features/admin/access";
import { ADMIN_MODULES, MODULE_GROUPS } from "@/features/admin/modules";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { listPanels } from "@/features/admin/roles/service";
import { PanelEditor } from "@/features/admin/roles/components/RoleForms";
import { RolesTabs } from "@/features/admin/roles/components/RolesTabs";
import { getStaffAccess, hasPerm } from "@/features/admin/rbac";

export const metadata = { title: "Panels" };

export default async function PanelsPage() {
  await requirePermission("staff", "view");
  const [panels, canEdit, me] = await Promise.all([listPanels(), can("staff", "edit"), getStaffAccess()]);
  // you can only put modules into a panel that you can open yourself
  const groups = MODULE_GROUPS.map((g) => ({ group: g, modules: ADMIN_MODULES.filter((m) => m.group === g && me && (me.isOwner || me.isAll || hasPerm(me, m.key, "view"))).map((m) => ({ key: m.key, label: m.label })) })).filter((g) => g.modules.length);
  return (
    <div>
      <PageHeader title="Panels" description="A panel is a menu: pick the modules from the registry and attach it to a role or a login type. People see only those pages, even if their role allows more." />
      <RolesTabs active="panels" />
      <div className="space-y-4">
        {canEdit && <Panel title="New panel"><PanelEditor groups={groups} /></Panel>}
        {panels.map((p) => (
          <Panel key={p.id} title={`${p.label}${p.is_active ? "" : " (off)"}`} action={<span className="text-[12px] text-muted">{p.roles} role{p.roles === 1 ? "" : "s"} use it</span>}>
            {canEdit ? <PanelEditor panel={p} groups={groups} /> : <p className="text-[13px] text-muted">{p.modules.join(", ")}</p>}
          </Panel>
        ))}
        {!panels.length && !canEdit && <p className="text-sm text-muted">No panels yet.</p>}
      </div>
    </div>
  );
}
