import Link from "next/link";
import { LockKeyhole, Plus, Users } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { listRoles } from "@/features/admin/staff/queries";
import { ADMIN_MODULES } from "@/features/admin/modules";
import { PageHeader } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { RolesTabs } from "@/features/admin/roles/components/RolesTabs";

export const metadata = { title: "Roles & permissions" };

export default async function RolesPage() {
  await requirePermission("staff", "view");
  const [roles, canEdit] = await Promise.all([listRoles(), can("staff", "edit")]);
  return (
    <div>
      <PageHeader
        title="Roles & permissions"
        description="A role is a bundle of access: for each module, who can see, change, delete and export. Give people a role, then add exceptions on their own page."
        actions={canEdit && <Link href="/admin/roles/new" className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-600"><Plus className="size-4" /> New role</Link>}
      />
      <RolesTabs active="roles" />
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {roles.map((r) => (
          <li key={r.id}>
            <Link href={`/admin/roles/${r.id}`} className="flex h-full flex-col rounded-2xl border border-line bg-white p-4 transition hover:border-ink/15 hover:shadow-card">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-display text-lg font-bold tracking-tight">{r.name}</h2>
                <div className="flex shrink-0 gap-1">
                  {r.is_all ? <Badge tone="dark"><LockKeyhole className="size-3" /> full access</Badge> : null}
                  {r.is_system ? <Badge tone="muted">built-in</Badge> : <Badge tone="brand">custom</Badge>}
                </div>
              </div>
              <p className="mt-1 flex-1 text-[13px] text-muted">{r.description || "No description."}</p>
              <p className="mt-3 flex items-center gap-4 border-t border-line pt-3 text-[12px] text-muted">
                <span className="flex items-center gap-1.5"><Users className="size-3.5" /> {r.members} {r.members === 1 ? "person" : "people"}</span>
                <span>{r.is_all ? "all modules" : `${r.modules} of ${ADMIN_MODULES.length} modules`}</span>
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
