import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock, MapPin, Phone, User } from "lucide-react";
import { getAdminOrder } from "@/features/admin/queries";
import { Panel, Thumb, td, th } from "@/features/admin/components/AdminUI";
import { OrderStatusForm } from "@/features/admin/components/OrderStatusForm";
import { Badge } from "@/components/ui/Bits";
import { NEXT_STATUS, statusLabel, statusTone } from "@/features/orders/status";
import { formatDate, formatINR } from "@/lib/format";

export const metadata = { title: "Order" };

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getAdminOrder(Number(id));
  if (!data) notFound();
  const { o, items, log } = data;
  const subtotal = items.reduce((a, i) => a + Number(i.total), 0);
  const shipping = Math.max(0, Number(o.total_amount) - subtotal);
  const next = (NEXT_STATUS[o.status] ?? []).map((v) => ({ value: v, label: statusLabel(v) }));

  return (
    <div>
      <Link href="/admin/orders" className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> All orders
      </Link>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-brand">{o.store_name ? `Storefront · ${o.store_name}` : "Sky marketplace"}</p>
          <h1 className="mt-1 font-mono text-2xl font-bold tracking-tight sm:text-[28px]">{o.code}</h1>
          <p className="text-sm text-muted">Placed {formatDate(o.date_created, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</p>
        </div>
        <div className="flex gap-2">
          <Badge tone={statusTone(o.status)} className="px-3 py-1 text-[12px]">
            {statusLabel(o.status)}
          </Badge>
          <Badge tone={o.payment_status === "paid" ? "ok" : "warn"} className="px-3 py-1 text-[12px] uppercase">
            {o.payment_method ?? "—"} · {o.payment_status}
          </Badge>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-4">
          <Panel title={`Items (${items.length})`} bodyClass="p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-[13px]">
                <thead className="border-b border-line bg-mist/60">
                  <tr>
                    <th className={th}>Product</th>
                    <th className={th}>Seller</th>
                    <th className={`${th} text-right`}>Price</th>
                    <th className={`${th} text-right`}>Qty</th>
                    <th className={`${th} text-right`}>Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((i) => (
                    <tr key={i.id}>
                      <td className={td}>
                        <div className="flex items-center gap-3">
                          <Thumb src={i.image_path} className="size-11 rounded-xl" />
                          <span className="font-medium">{i.product_name}</span>
                        </div>
                      </td>
                      <td className={`${td} text-muted`}>{i.seller}</td>
                      <td className={`${td} text-right tabular-nums`}>{formatINR(i.price)}</td>
                      <td className={`${td} text-right tabular-nums`}>{i.quantity}</td>
                      <td className={`${td} text-right font-semibold tabular-nums`}>{formatINR(i.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="ml-auto max-w-xs space-y-1.5 border-t border-line p-4 text-[13px]">
              <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="tabular-nums">{formatINR(subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Shipping</dt><dd className="tabular-nums">{shipping ? formatINR(shipping) : "Free"}</dd></div>
              <div className="flex justify-between border-t border-line pt-1.5 font-display text-base font-bold"><dt>Total</dt><dd className="tabular-nums">{formatINR(o.total_amount)}</dd></div>
            </dl>
          </Panel>

          <Panel title="History">
            {log.length === 0 ? (
              <p className="text-[13px] text-muted">No status changes recorded yet. Updates you make here appear in this timeline.</p>
            ) : (
              <ol className="relative space-y-4 border-l border-line pl-5">
                {log.map((l) => (
                  <li key={l.id} className="relative">
                    <span className="absolute -left-[26px] top-1 size-3 rounded-full border-2 border-white bg-brand ring-1 ring-brand/30" />
                    <p className="text-[13px] font-semibold">{/^\d+$/.test(l.status) ? statusLabel(Number(l.status)) : l.status}</p>
                    {l.notes && <p className="text-[13px] text-muted">{l.notes}</p>}
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-faint">
                      <Clock className="size-3" /> {formatDate(l.date_created, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                      {l.staff ? ` · ${l.staff}` : ""}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>

        <aside className="space-y-4">
          <Panel title="Update status">
            <OrderStatusForm id={o.id} current={o.status} currentLabel={statusLabel(o.status)} next={next} tracking={o.tracking_id} />
          </Panel>
          <Panel title="Customer">
            <ul className="space-y-2 text-[13px]">
              <li className="flex items-start gap-2"><User className="mt-0.5 size-4 text-faint" /> <span><span className="font-semibold">{o.customer_name ?? o.recipient_name ?? "Guest"}</span><br /><span className="text-muted">{o.customer_email}</span></span></li>
              {(o.customer_mobile || o.recipient_phone) && <li className="flex items-center gap-2"><Phone className="size-4 text-faint" /> {o.customer_mobile ?? o.recipient_phone}</li>}
              <li className="flex items-start gap-2"><MapPin className="mt-0.5 size-4 text-faint" /> <span className="text-muted">{o.delivery_address}</span></li>
            </ul>
            {o.store_name && o.source_user_id && (
              <Link href={`/admin/entrepreneurs/${o.source_user_id}`} className="mt-3 inline-block text-[12px] font-semibold text-brand">
                View {o.store_name} →
              </Link>
            )}
          </Panel>
          {o.notes && (
            <Panel title="Customer note">
              <p className="text-[13px] text-muted">{o.notes}</p>
            </Panel>
          )}
        </aside>
      </div>
    </div>
  );
}
