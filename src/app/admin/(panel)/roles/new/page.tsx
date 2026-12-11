import { requirePermission } from "@/features/admin/access";
import { getStaffAccess } from "@/features/admin/rbac";
import { ADMIN_MODULES, ALL_PERMS, type PermSet } from "@/features/admin/modules";
import { PageHeader } from "@/features/admin/components/AdminUI";
import { RoleEditor, emptyPerms } from "@/features/admin/components/RoleEditor";

export const metadata = { title: "New role" };

export default async function NewRole() {
  await requirePermission("staff", "edit");
  const me = (await getStaffAccess())!;
  const grantable: Record<string, PermSet> = Object.fromEntries(ADMIN_MODULES.map((m) => [m.key, me.isOwner || me.isAll ? { ...ALL_PERMS } : { ...me.perms[m.key]! }]));
  return (
    <div>
      <PageHeader title="New role" description="Pick a name, then tick what people with this role can do. You can only hand out access you have yourself." />
      <RoleEditor role={null} perms={emptyPerms()} grantable={grantable} canEdit />
    </div>
  );
}
