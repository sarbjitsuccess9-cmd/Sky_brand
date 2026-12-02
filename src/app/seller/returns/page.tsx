import Link from "next/link";
import { Undo2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDate, formatINR } from "@/lib/format";
import { getSeller } from "@/features/seller/identity";
import { listReturns } from "@/features/seller/returns/queries";
import { RETURN_LABEL } from "@/features/seller/returns/constants";
import { ReturnActions } from "@/features/seller/returns/components/ReturnActions";
import { Badge, Card, EmptyState, PageHeader, Thumb, type Tone } from "@/features/seller/ui/kit";

export const metadata = { title: "Returns" };
const TONE: Record<string, Tone> = { requested: "warning", approved: "info", picked_up: "primary", refunded: "success", rejected: "danger" };

export default async function SellerReturns({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view = "open" } = await searchParams;
  const seller = await getSeller();
  const rows = await listReturns(seller, view === "all" ? undefined : view);
  return (
    <>
      <PageHeader eyebrow="After-sales" title="Returns & refunds" subtitle="Approve, arrange pickup and refund. Refunded units go straight back into stock." />
      <nav className="mb-4 flex gap-1.5">
        {[["open", "Open"], ["closed", "Closed"], ["all", "All"]].map(([k, l]) => (
          <Link key={k} href={`/seller/returns?view=${k}`} className={cn("ph-btn ph-btn-sm", view === k ? "ph-btn-primary" : "ph-btn-phoenix")}>{l}</Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <Card><EmptyState icon={<Undo2 className="size-6" />} title="No returns here" body="When a buyer asks for a return, record it from the order page." /></Card>
      ) : (
        <div className="grid gap-3 xl:grid-cols-2">
          {rows.map((r) => (
            <Card key={r.id}>
              <div className="flex items-start gap-3">
                <Thumb src={r.image_path} size={56} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="ph-strong truncate font-extrabold">{r.product_name}</p>
                    <Badge tone={TONE[r.status]}>{RETURN_LABEL[r.status]}</Badge>
                  </div>
                  <p className="ph-muted text-[12.5px]">
                    {r.customer_name ?? "Buyer"} · ×{r.quantity} · {formatINR(r.refund_amount)} ·{" "}
                    {r.code ? <Link href={`/seller/orders/${encodeURIComponent(r.code)}`} className="ph-primary font-bold hover:underline">{r.code}</Link> : "order"} · {formatDate(r.created_at)}
                  </p>
                  <p className="ph-strong mt-1.5 text-[13px] font-semibold">{r.reason}</p>
                  {r.details && <p className="ph-muted text-[12.5px]">{r.details}</p>}
                  {r.seller_note && <p className="ph-muted mt-1 text-[12px]">Your note: {r.seller_note}</p>}
                  <ReturnActions id={r.id} status={r.status} refund={Number(r.refund_amount)} />
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
