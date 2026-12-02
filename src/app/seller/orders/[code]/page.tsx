import { notFound } from "next/navigation";
import { MapPin, Phone, Mail } from "lucide-react";
import { formatDate, formatINR } from "@/lib/format";
import { NEXT_STATUS, statusLabel } from "@/features/orders/status";
import { getSeller } from "@/features/seller/identity";
import { getOrder } from "@/features/seller/queries";
import { Badge, Card, LinkBtn, PageHeader, Table, Thumb } from "@/features/seller/ui/kit";
import { PaymentBadge, StatusBadge } from "@/features/seller/components/OrderBits";
import { CreateReturnForm, OrderActions } from "@/features/seller/orders/components/OrderActions";
import { RETURN_LABEL } from "@/features/seller/returns/constants";

export const metadata = { title: "Order" };

export default async function SellerOrder({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const seller = await getSeller();
  const o = await getOrder(seller, decodeURIComponent(code));
  if (!o) notFound();
  const mine = o.items.filter((i) => i.mine);
  const shared = mine.length !== o.items.length;
  const myTotal = mine.reduce((s, i) => s + Number(i.total), 0);

  return (
    <>
      <PageHeader
        eyebrow={`Placed ${formatDate(o.date_created)}`}
        title={<span className="flex flex-wrap items-center gap-3">Order {o.code} <StatusBadge status={o.status} /></span>}
        subtitle={shared ? "This order also has items from other sellers — Sky operations updates its status." : undefined}
        actions={<LinkBtn href="/seller/orders" variant="phoenix">All orders</LinkBtn>}
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Card title="Items" subtitle={`Your share ${formatINR(myTotal)}`}>
            <Table>
              <thead>
                <tr><th>Product</th><th>Qty</th><th className="text-right">Total</th></tr>
              </thead>
              <tbody>
                {o.items.map((i) => (
                  <tr key={i.id} style={i.mine ? undefined : { opacity: 0.55 }}>
                    <td>
                      <span className="flex items-center gap-3">
                        <Thumb src={i.image_path} size={44} />
                        <span>
                          <span className="ph-strong block font-bold">{i.product_name}</span>
                          <span className="ph-muted text-[12px]">{formatINR(i.price)} each{!i.mine && " · another seller"}</span>
                        </span>
                      </span>
                    </td>
                    <td className="tabular-nums">×{i.quantity}</td>
                    <td className="ph-strong text-right font-extrabold tabular-nums">{formatINR(i.total)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
          <Card title="Timeline">
            <ol className="space-y-3">
              {o.log.map((l, i) => (
                <li key={i} className="flex gap-3">
                  <span className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ background: "var(--phoenix-primary)" }} />
                  <span className="text-[13px]">
                    <span className="ph-strong font-bold">{Number.isNaN(Number(l.status)) ? l.status : statusLabel(Number(l.status))}</span>
                    <span className="ph-muted"> · {formatDate(l.date_created, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
                    {l.notes && <span className="ph-muted block">{l.notes}</span>}
                  </span>
                </li>
              ))}
              {o.log.length === 0 && <li className="ph-muted text-[13px]">No updates yet.</li>}
            </ol>
          </Card>
          {o.status === 4 || o.status === 3 || o.returns.length ? (
            <Card title="Returns" subtitle="Buyer called or messaged about a problem? Record it here.">
              {o.returns.length > 0 && (
                <ul className="mb-4 space-y-2">
                  {o.returns.map((r) => (
                    <li key={r.id} className="ph-surface flex items-center justify-between rounded-2xl px-3 py-2 text-[13px]">
                      <span className="ph-strong font-semibold">{r.product_name}</span>
                      <span className="flex items-center gap-2">
                        <span className="tabular-nums">{formatINR(r.refund_amount)}</span>
                        <Badge tone={r.status === "refunded" ? "success" : r.status === "rejected" ? "danger" : "warning"}>{RETURN_LABEL[r.status as keyof typeof RETURN_LABEL] ?? r.status}</Badge>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {mine.length > 0 && <CreateReturnForm items={mine.map((i) => ({ id: i.id, product_name: i.product_name, quantity: i.quantity }))} />}
            </Card>
          ) : null}
        </div>
        <div className="space-y-4">
          <Card title="Next step">{shared ? <p className="ph-muted text-[13px]">Handled by Sky operations.</p> : <OrderActions code={o.code} next={NEXT_STATUS[o.status] ?? []} />}</Card>
          <Card title="Buyer">
            <p className="ph-strong font-extrabold">{o.recipient_name || o.customer_name || "Guest"}</p>
            <ul className="ph-muted mt-2 space-y-1.5 text-[13px]">
              <li className="flex gap-2"><MapPin className="mt-0.5 size-4 shrink-0" /> {o.delivery_address}</li>
              {(o.recipient_phone || o.customer_mobile) && <li className="flex gap-2"><Phone className="size-4" /> <a href={`tel:${o.recipient_phone || o.customer_mobile}`} className="hover:underline">{o.recipient_phone || o.customer_mobile}</a></li>}
              {o.customer_email && <li className="flex gap-2"><Mail className="size-4" /> <a href={`mailto:${o.customer_email}`} className="hover:underline">{o.customer_email}</a></li>}
            </ul>
          </Card>
          <Card title="Payment">
            <PaymentBadge method={o.payment_method} status={o.payment_status} />
            <p className="ph-muted mt-2 text-[13px]">Order total {formatINR(o.total_amount)}</p>
            {o.tracking_id && <p className="ph-muted mt-1 text-[13px]">Tracking <b className="ph-strong">{o.tracking_id}</b></p>}
          </Card>
        </div>
      </div>
    </>
  );
}
