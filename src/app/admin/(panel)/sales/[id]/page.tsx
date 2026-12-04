import Link from "next/link";
import { notFound } from "next/navigation";
import { query } from "@/lib/db";
import { toNumber } from "@/lib/format";
import { PageHeader, Panel, Thumb } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { adminEntries, getSale } from "@/features/sales/queries";
import { ReviewButtons, SaleForm } from "@/features/sales/components/AdminSaleForm";

export const metadata = { title: "Sale entries" };
const TONE = { pending: "gold", approved: "ok", rejected: "sale" } as const;
const WHO = { entrepreneur: "Business", vendor: "B2B seller", retailer: "Retail seller" } as const;

export default async function AdminSalePage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const sale = Number.isInteger(id) ? await getSale(id) : null;
  if (!sale) notFound();
  const [entries, cats] = await Promise.all([
    adminEntries(id),
    query<{ id: number; name: string }>("SELECT id, name FROM category_list WHERE status = 1 AND delete_flag = 0 AND eb_vendor_id IS NULL ORDER BY sort_order, name"),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title={sale.name} description="Review what was opted in. Approved products show a sale badge and appear on /sales." actions={<Link href="/admin/sales" className="text-[13px] font-semibold text-brand">← All sales</Link>} />
      <Panel title={`Entries · ${entries.length}`}>
        {entries.length === 0 ? <p className="py-6 text-center text-[13.5px] text-muted">No one has joined yet.</p> : (
          <ul className="divide-y divide-line">
            {entries.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-3 py-3">
                <Thumb src={e.image_path} />
                <div className="min-w-0 flex-1 basis-48">
                  <p className="truncate text-[14px] font-semibold">{e.product_name}</p>
                  <p className="text-[12.5px] text-muted">{e.owner_name ?? "—"} · {WHO[e.owner_role as keyof typeof WHO]} · ₹{toNumber(e.price)} → <b className="text-ink">₹{toNumber(e.sale_price)}</b> ({Math.round((1 - toNumber(e.sale_price) / Math.max(1, toNumber(e.price))) * 100)}% off)</p>
                </div>
                <Badge tone={TONE[e.status]}>{e.status}</Badge>
                <ReviewButtons entryId={e.id} status={e.status} />
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Sale details"><SaleForm sale={sale} categories={cats} /></Panel>
    </div>
  );
}
