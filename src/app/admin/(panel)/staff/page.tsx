import { maskEmail, maskPhone } from "@/features/users360/roles";
import Link from "next/link";
import { Download, ShieldCheck, UserPlus } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { listRoles, listStaff } from "@/features/admin/staff/queries";
import { PageHeader, Panel, Table, th, td, filterInput } from "@/features/admin/components/AdminUI";
import { AutoSubmitSelect } from "@/features/admin/components/ActionForm";
import { CreateStaffForm } from "@/features/admin/components/CreateStaffForm";
import { Avatar, Badge, EmptyState } from "@/components/ui/Bits";
import { timeAgo } from "@/lib/format";

export const metadata = { title: "Staff" };

const TONE = { active: "ok", suspended: "sale", invited: "warn" } as const;

export default async function StaffPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("staff", "view");
  const sp = await searchParams;
  const [rows, roles, canEdit, canExport] = await Promise.all([
    listStaff({ q: sp.q, status: sp.status, role: Number(sp.role) || undefined }),
    listRoles(),
    can("staff", "edit"),
    can("staff", "export"),
  ]);
  const exportQs = new URLSearchParams(Object.entries(sp).filter(([k, v]) => v && k !== "new") as [string, string][]).toString();
  return (
    <div>
      <PageHeader
        title="Staff"
        description="Everyone who can sign in to this console, what they can do, and when they last did."
        actions={
          <>
            {canExport && <Link href={`/admin/staff/export${exportQs ? `?${exportQs}` : ""}`} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Download className="size-4" /> Export CSV</Link>}
            <Link href="/admin/roles" className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><ShieldCheck className="size-4" /> Roles</Link>
          </>
        }
      />
      {canEdit && (
        <details open={sp.new === "1"} className="group mb-4 rounded-2xl border border-line bg-white">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold marker:hidden"><UserPlus className="size-4 text-brand" /> Add a staff member <span className="ml-auto text-[12px] font-normal text-muted group-open:hidden">open</span></summary>
          <div className="border-t border-line p-4"><CreateStaffForm roles={roles.map((r) => ({ id: r.id, name: r.name, description: r.description }))} /></div>
        </details>
      )}
      <form className="mb-3 flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Name, e-mail, mobile or id…" className={`${filterInput} w-full sm:w-64`} aria-label="Search staff" />
        <AutoSubmitSelect name="role" defaultValue={sp.role ?? ""} aria-label="Role">
          <option value="">Every role</option>
          {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </AutoSubmitSelect>
        <AutoSubmitSelect name="status" defaultValue={sp.status ?? ""} aria-label="Status">
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="invited">Invited</option>
          <option value="suspended">Suspended</option>
        </AutoSubmitSelect>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Filter</button>
        {(sp.q || sp.role || sp.status) && <Link href="/admin/staff" className="text-[13px] font-medium text-muted hover:text-ink">Clear</Link>}
      </form>
      {rows.length === 0 ? (
        <EmptyState icon={<UserPlus className="size-5" />} title="No staff match" body="Try clearing the filters." />
      ) : (
        <Table head={<><th className={th}>Person</th><th className={th}>Role</th><th className={th}>Status</th><th className={th}>Last sign-in</th><th className={th} /></>}>
          {rows.map((r) => (
            <tr key={r.user_id} className="hover:bg-mist/40">
              <td className={td}>
                <Link href={`/admin/staff/${r.user_id}`} className="flex items-center gap-3">
                  <Avatar name={r.name || r.email} size={34} />
                  <span className="min-w-0"><span className="block truncate font-semibold">{r.name || "—"}</span><span className="block truncate text-[12px] text-muted">{maskEmail(r.email)}{r.mobile ? ` · ${maskPhone(r.mobile)}` : ""}</span></span>
                </Link>
              </td>
              <td className={td}>
                <span className="font-medium">{r.is_owner ? "Owner" : (r.role_name ?? "No role")}</span>
                {r.overrides > 0 && <span className="ml-1.5 text-[11px] text-brand">+{r.overrides} exceptions</span>}
                {r.job_title && <span className="block text-[12px] text-muted">{r.job_title}</span>}
              </td>
              <td className={td}>
                <Badge tone={TONE[r.status]}>{r.status}</Badge>
                {r.must_reset ? <Badge tone="warn" className="ml-1">must reset password</Badge> : null}
              </td>
              <td className={`${td} text-muted`}>{r.last_login_at ? <span title={r.last_login_ip ?? ""}>{timeAgo(r.last_login_at)}</span> : "Never"}</td>
              <td className={`${td} text-right`}><Link href={`/admin/staff/${r.user_id}`} className="text-[12px] font-semibold text-brand">Manage →</Link></td>
            </tr>
          ))}
        </Table>
      )}
      <Panel className="mt-4" bodyClass="text-[13px] text-muted">
        Staff can never raise their own access, and nobody can hand out access they do not hold themselves. Owners cannot be edited or removed by anyone else. Every change here is written to the <Link href="/admin/audit" className="font-semibold text-brand">audit log</Link>.
      </Panel>
    </div>
  );
}
