import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { query } from "@/lib/db";
import { formatDate, formatINR } from "@/lib/format";
import { SettleBill, StatusSelect } from "@/features/mlmbiz/components/AdminButtons";

export const metadata = { title: "MLM programmes" };

type Row = { id: number; name: string; slug: string; status: string; brand: string | null; email: string | null; members: number; sales: number; paid_out: number; bill_id: number | null; bill_total: number | null; bill_status: string | null; bill_tier: string | null; created_at: string; live_at: string | null };

export default async function MlmProgramsPage() {
  const rows = await query<Row>(
    `SELECT p.id, p.name, p.slug, p.status, e.business_name AS brand, e.email, p.created_at, p.live_at,
            (SELECT COUNT(*) FROM mlmbiz_members m WHERE m.program_id = p.id AND m.is_root = 0) AS members,
            (SELECT COALESCE(SUM(amount), 0) FROM mlmbiz_orders o WHERE o.program_id = p.id AND o.payment_status = 'paid') AS sales,
            (SELECT COALESCE(SUM(amount), 0) FROM mlmbiz_ledger l WHERE l.program_id = p.id AND l.amount > 0 AND l.component IS NOT NULL) AS paid_out,
            b.id AS bill_id, b.total AS bill_total, b.status AS bill_status, b.tier AS bill_tier
     FROM mlmbiz_programs p LEFT JOIN eb_vendor_list e ON e.id = p.eb_vendor_id
     LEFT JOIN mlmbiz_bills b ON b.id = (SELECT MAX(id) FROM mlmbiz_bills WHERE program_id = p.id AND status <> 'cancelled')
     ORDER BY p.id DESC LIMIT 300`,
  );
  const tone = (s: string) => (s === "live" ? "ok" : s === "closed" ? "sale" : "warn") as "ok" | "sale" | "warn";
  return (
    <div>
      <PageHeader title="MLM programmes" description="Every network-marketing programme built by an entrepreneur on Sky: status, bill and the money moving through it." />
      <Panel>
        {!rows.length ? <p className="text-[14px] text-muted">No programmes yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-[13.5px]">
              <thead><tr className="text-[11px] uppercase tracking-wider text-faint"><th className="py-2 pr-3">Programme</th><th className="pr-3">Brand</th><th className="pr-3">Members</th><th className="pr-3">Sales</th><th className="pr-3">Paid out</th><th className="pr-3">Bill</th><th>Status override</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-line align-top">
                    <td className="py-3 pr-3"><b>{r.name}</b><span className="block text-[12px] text-muted">#{r.id} · /m/{r.slug} · {formatDate(r.created_at)}</span><Badge tone={tone(r.status)}>{r.status.replace("_", " ")}</Badge></td>
                    <td className="pr-3">{r.brand ?? "—"}<span className="block text-[12px] text-muted">{r.email}</span></td>
                    <td className="pr-3">{r.members}</td>
                    <td className="pr-3">{formatINR(r.sales)}</td>
                    <td className="pr-3">{formatINR(r.paid_out)}{Number(r.sales) > 0 && <span className="block text-[12px] text-muted">{Math.round((Number(r.paid_out) / Number(r.sales)) * 100)}% of sales</span>}</td>
                    <td className="pr-3">{r.bill_id ? <><b>{formatINR(r.bill_total)}</b> <span className="text-[12px] capitalize text-muted">{r.bill_tier} · {r.bill_status}</span>{r.bill_status === "quote" && <div className="mt-1"><SettleBill id={r.bill_id} /></div>}</> : "—"}</td>
                    <td><StatusSelect id={r.id} status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
