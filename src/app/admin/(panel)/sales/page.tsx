import Link from "next/link";
import { query } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { PageHeader } from "@/features/admin/components/AdminUI";
import { AddPanel } from "@/features/admin/components/ContentForms";
import { Badge } from "@/components/ui/Bits";
import { adminListSales } from "@/features/sales/queries";
import { SaleForm } from "@/features/sales/components/AdminSaleForm";
import { saleIsLive } from "@/features/sales/types";

export const metadata = { title: "Upcoming sales" };

export default async function AdminSalesPage() {
  const [sales, cats] = await Promise.all([
    adminListSales(),
    query<{ id: number; name: string }>("SELECT id, name FROM category_list WHERE status = 1 AND delete_flag = 0 AND eb_vendor_id IS NULL ORDER BY sort_order, name"),
  ]);
  return (
    <div>
      <PageHeader title="Upcoming sales" description="Create a sale event, set its rules, then approve the products that sellers and entrepreneurs opt in." />
      <AddPanel title="Create a sale"><SaleForm categories={cats} /></AddPanel>
      <div className="grid gap-3 lg:grid-cols-2">
        {sales.map((s) => (
          <Link key={s.id} href={`/admin/sales/${s.id}`} className="rounded-2xl border border-line bg-white p-4 transition hover:border-ink/20 hover:shadow-card">
            <div className="flex items-center justify-between gap-2">
              <h2 className="truncate font-display text-[16px] font-bold">{s.name}</h2>
              <Badge tone={s.status !== "published" ? "muted" : saleIsLive(s) ? "ok" : "brand"}>{s.status !== "published" ? s.status : saleIsLive(s) ? "Live" : "Upcoming"}</Badge>
            </div>
            <p className="mt-1 text-[13px] text-muted">{formatDate(s.starts_at)} – {formatDate(s.ends_at)} · min {s.min_discount}% off</p>
            <p className="mt-2 text-[13px]"><b>{s.entries}</b> entries · <b className="text-gold">{s.pending}</b> waiting · <b className="text-ok">{s.approved}</b> approved</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
