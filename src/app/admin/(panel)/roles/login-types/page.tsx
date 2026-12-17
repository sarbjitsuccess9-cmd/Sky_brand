import { can, requirePermission } from "@/features/admin/access";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { LANDING_CHOICES, listLoginTypes, listPanels, rolesWithMeta } from "@/features/admin/roles/service";
import { LoginTypeEditor } from "@/features/admin/roles/components/RoleForms";
import { RolesTabs } from "@/features/admin/roles/components/RolesTabs";

export const metadata = { title: "Login types" };

export default async function LoginTypesPage() {
  await requirePermission("staff", "view");
  const [types, panels, roles, canEdit] = await Promise.all([listLoginTypes(), listPanels(), rolesWithMeta(), can("staff", "edit")]);
  const rolesOpt = roles.filter((r) => r.role_key !== "owner").map((r) => ({ id: r.id, name: r.name }));
  const panelOpt = panels.filter((p) => p.is_active).map((p) => ({ id: p.id, label: p.label }));
  return (
    <div>
      <PageHeader title="Login types" description="A login type is a sign-in door with its own address (for example /staff/hr). It names who may use it, where they land and which panel they get. Same password check, same security as the main staff sign-in." />
      <RolesTabs active="login-types" />
      <p className="mb-4 rounded-xl bg-warn/10 px-4 py-3 text-[13px] text-warn">A door is a public web address. If you switched on a secret staff sign-in address (ADMIN_LOGIN_PATH) or an IP allow-list, doors honour the allow-list but are still a second place to sign in, so only open the ones you need.</p>
      <div className="space-y-4">
        {canEdit && <Panel title="New login type"><LoginTypeEditor roles={rolesOpt} panels={panelOpt} landings={LANDING_CHOICES} /></Panel>}
        {types.map((t) => (
          <Panel key={t.id} title={`${t.label}  ·  /staff/${t.slug}${t.is_active ? "" : "  (closed)"}`}>
            {canEdit ? <LoginTypeEditor lt={t} roles={rolesOpt} panels={panelOpt} landings={LANDING_CHOICES} /> : <p className="text-[13px] text-muted">For {t.role_names.join(", ")}</p>}
          </Panel>
        ))}
      </div>
    </div>
  );
}
