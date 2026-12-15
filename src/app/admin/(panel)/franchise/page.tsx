import Link from "next/link";
import { Download } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader, Pager, StatCard, Table, filterInput, td, th } from "@/features/admin/components/AdminUI";
import { AutoSubmitSelect } from "@/features/admin/components/ActionForm";
import { Pill } from "@/features/pros/components/ui";
import { inr, when } from "@/features/pros/components/ui";
import { ChainBar } from "@/features/chains/ChainBar";
import { franchiseCounts, listFranchises } from "@/features/chains/queries";

export const metadata = { title: "Franchise" };
const TYPES = ["exclusive", "non_exclusive", "master_franchise", "sub_franchise", "retail_outlet", "service_center"];
const STATUSES = ["pending", "approved", "suspended", "rejected"];
const TONE: Record<string, "ok" | "warn" | "sale" | "muted"> = { approved: "ok", pending: "warn", suspended: "sale", rejected: "muted" };
const nice = (s: string | null) => (s ?? "").replace(/_/g, " ");

export default async function AdminFranchisePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("network", "view");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const [{ rows, total }, c, canExport] = await Promise.all([listFranchises({ q: sp.q, status: sp.status, type: sp.type, state: sp.state, page, pageSize: 25 }), franchiseCounts(), can("network", "export")]);
  const qs = new URLSearchParams(Object.entries({ q: sp.q, status: sp.status, type: sp.type, state: sp.state }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <div>
      <PageHeader title="Franchise partners" description="Territories, targets, commissions and agreements for every franchise and outlet. Open one to approve, set terms or check papers."
        actions={canExport ? <Link href={`/admin/franchise/export?${qs}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Download className="size-3.5" /> Export CSV</Link> : undefined} />
      <ChainBar current="franchise" />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Waiting for approval" value={c.pending} tone={c.pending ? "warn" : "ok"} href="/admin/franchise?status=pending" />
        <StatCard label="Active franchises" value={c.approved} tone="ok" href="/admin/franchise?status=approved" />
        <StatCard label="Agreements ending in 60 days" value={c.expiring} tone={c.expiring ? "warn" : "ok"} />
        <StatCard label="Outstanding with Sky" value={inr(c.outstanding)} />
      </div>
      <form className="mb-3 flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Name, franchise, code, e-mail, mobile, city" className={`${filterInput} w-full sm:w-80`} />
        <AutoSubmitSelect name="status" defaultValue={sp.status ?? ""} aria-label="Status"><option value="">Any status</option>{STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</AutoSubmitSelect>
        <AutoSubmitSelect name="type" defaultValue={sp.type ?? ""} aria-label="Type"><option value="">Any type</option>{TYPES.map((s) => <option key={s} value={s}>{nice(s)}</option>)}</AutoSubmitSelect>
        <input name="state" defaultValue={sp.state} placeholder="State" className={`${filterInput} w-32`} />
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Search</button>
      </form>
      <Table head={<><th className={th}>Franchise</th><th className={th}>Type</th><th className={th}>Territory</th><th className={th}>Status</th><th className={th}>Royalty</th><th className={th}>Monthly target</th><th className={th}>Agreement ends</th><th className={th}>Owes</th></>}>
        {rows.length === 0 && <tr><td className={`${td} py-8 text-center text-muted`} colSpan={8}>No franchise partners match.</td></tr>}
        {rows.map((f) => (
          <tr key={f.id} className="hover:bg-mist/40">
            <td className={td}><Link href={`/admin/franchise/${f.id}`} className="font-semibold hover:text-brand">{f.franchise_name || f.name}</Link><span className="block text-[12px] text-faint">{f.franchisee_code ?? `#${f.id}`} · {f.name}</span></td>
            <td className={`${td} capitalize`}>{nice(f.franchise_type) || "—"}</td>
            <td className={td}>{f.franchise_territory || [f.outlet_city, f.outlet_state].filter(Boolean).join(", ") || "—"}</td>
            <td className={td}><Pill tone={TONE[f.approval_status] ?? "muted"}>{f.approval_status}</Pill></td>
            <td className={`${td} tabular-nums`}>{f.royalty_percentage != null ? `${f.royalty_percentage}%` : "—"}</td>
            <td className={`${td} tabular-nums`}>{f.minimum_monthly_target ? inr(f.minimum_monthly_target) : "—"}</td>
            <td className={`${td} whitespace-nowrap text-muted`}>{f.agreement_valid_until ? when(f.agreement_valid_until) : "—"}</td>
            <td className={`${td} tabular-nums`}>{f.outstanding_balance ? inr(f.outstanding_balance) : "—"}</td>
          </tr>
        ))}
      </Table>
      <Pager page={page} total={total} pageSize={25} basePath="/admin/franchise" params={{ q: sp.q, status: sp.status, type: sp.type, state: sp.state }} />
    </div>
  );
}
