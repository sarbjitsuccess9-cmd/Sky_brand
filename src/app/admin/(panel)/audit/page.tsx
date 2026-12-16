import Link from "next/link";
import { Download, History } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { auditActions, listAudit } from "@/features/admin/audit";
import { ADMIN_MODULES } from "@/features/admin/modules";
import { listStaffOptions } from "@/features/admin/staff/queries";
import { PageHeader, Pager, filterInput } from "@/features/admin/components/AdminUI";
import { AutoSubmitSelect } from "@/features/admin/components/ActionForm";
import { AuditTable } from "@/features/admin/components/AuditTable";
import { EmptyState } from "@/components/ui/Bits";

export const metadata = { title: "Audit log" };
const PAGE = 40;

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("audit", "view");
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const filters = { staff: Number(sp.staff) || undefined, module: sp.module || undefined, action: sp.action || undefined, q: sp.q || undefined, from: sp.from || undefined, to: sp.to || undefined, target: sp.target || undefined };
  const [{ rows, total }, staff, actions, canExport] = await Promise.all([listAudit(filters, page, PAGE), listStaffOptions(), auditActions(), can("audit", "export")]);
  const qs = new URLSearchParams(Object.entries(sp).filter(([k, v]) => v && k !== "page") as [string, string][]).toString();
  const any = Object.values(filters).some(Boolean);
  return (
    <div>
      <PageHeader
        title="Audit log"
        description="Who did what, when and from where. Entries can't be edited or deleted from here."
        actions={canExport && <Link href={`/admin/audit/export${qs ? `?${qs}` : ""}`} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Download className="size-4" /> Export CSV</Link>}
      />
      <form className="mb-3 flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Search detail, action, name or target id…" className={`${filterInput} w-full sm:w-72`} aria-label="Search the audit log" />
        <AutoSubmitSelect name="staff" defaultValue={sp.staff ?? ""} aria-label="Staff member">
          <option value="">Every person</option>
          {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </AutoSubmitSelect>
        <AutoSubmitSelect name="module" defaultValue={sp.module ?? ""} aria-label="Module">
          <option value="">Every module</option>
          {ADMIN_MODULES.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
        </AutoSubmitSelect>
        <AutoSubmitSelect name="action" defaultValue={sp.action ?? ""} aria-label="Action">
          <option value="">Every action</option>
          {actions.map((a) => <option key={a} value={a}>{a}.*</option>)}
        </AutoSubmitSelect>
        <label className="flex items-center gap-1.5 text-[12px] text-muted">From <input type="date" name="from" defaultValue={sp.from} className={filterInput} /></label>
        <label className="flex items-center gap-1.5 text-[12px] text-muted">To <input type="date" name="to" defaultValue={sp.to} className={filterInput} /></label>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Filter</button>
        {any && <Link href="/admin/audit" className="text-[13px] font-medium text-muted hover:text-ink">Clear</Link>}
      </form>
      {rows.length === 0 ? (
        <EmptyState character={any ? "think" : "read"} icon={<History className="size-5" />} title={any ? "Nothing matches" : "No admin changes recorded yet"} body={any ? "Try widening the dates or clearing a filter." : "As soon as someone changes a plan, an order, a setting or a staff member it shows up here."} />
      ) : (
        <div className="rounded-2xl border border-line bg-white"><AuditTable rows={rows} /></div>
      )}
      <Pager page={page} total={total} pageSize={PAGE} basePath="/admin/audit" params={sp} />
    </div>
  );
}
