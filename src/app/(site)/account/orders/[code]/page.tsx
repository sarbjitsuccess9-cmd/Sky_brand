import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CreditCard, Gift, LifeBuoy, MapPin, Receipt, Truck, Undo2 } from "lucide-react";
import { requireRole } from "@/lib/session";
import { getOrderByCode, getStatusLog, listOrderReturns, listOrderShipping, returnEligibility } from "@/features/orders/queries";
import { ReturnPanel } from "@/features/orders/components/ReturnPanel";
import { cancelOrderAction } from "@/features/orders/actions";
import { statusLabel, statusTone } from "@/features/orders/status";
import { StatusTimeline } from "@/features/orders/components/StatusTimeline";
import { Badge, Img } from "@/components/ui/Bits";
import { formatDate, formatINR, idSlug } from "@/lib/format";

const RETURN_LABEL = { requested: "Requested", approved: "Approved", picked_up: "Picked up", refunded: "Refunded", rejected: "Declined" } as const;
const RETURN_TONE = { requested: "warn", approved: "brand", picked_up: "brand", refunded: "ok", rejected: "sale" } as const;

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ cancelled?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Order ${(await params).code}` };
}

export default async function OrderDetailPage({ params, searchParams }: Props) {
  const [{ code }, sp] = await Promise.all([params, searchParams]);
  const session = await requireRole("customer", `/account/orders/${code}`);
  const order = await getOrderByCode(decodeURIComponent(code));
  if (!order || order.client_id !== session.uid) notFound();
  const [items, log, returns, parcels] = await Promise.all([returnEligibility(order), getStatusLog(order.id), listOrderReturns(order.id), listOrderShipping(order.id)]);
  const returnOf = (itemId: number) => returns.find((r) => r.order_item_id === itemId && r.status !== "rejected") ?? returns.find((r) => r.order_item_id === itemId);
  const itemsTotal = items.reduce((n, i) => n + Number(i.total), 0);

  return (
    <div className="space-y-6">
      <Link href="/account" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted hover:text-ink"><ArrowLeft className="size-4" /> All orders</Link>
      {sp.cancelled && <p className="rounded-2xl bg-ok/10 px-4 py-3 text-sm font-medium text-ok">Your order has been cancelled. Any payment will be refunded within 5–7 working days.</p>}

      <section className="rounded-3xl border border-line bg-white p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[12px] text-muted">Order placed {formatDate(order.date_created, { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" })}</p>
            <h1 className="mt-1 flex flex-wrap items-center gap-3 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
              <span className="font-mono">{order.code}</span> <Badge tone={statusTone(order.status)} className="text-[12px]">{statusLabel(order.status)}</Badge>
            </h1>
            {order.tracking_id && <p className="mt-1 text-[13px] text-muted">Courier tracking: <b className="font-mono text-ink">{order.tracking_id}</b></p>}
          </div>
          {(order.status === 0 || order.status === 1) && (
            <form action={cancelOrderAction}>
              <input type="hidden" name="code" value={order.code} />
              <button className="rounded-full border border-line px-4 py-2 text-[13px] font-semibold text-sale transition hover:border-sale hover:bg-sale/5">Cancel order</button>
            </form>
          )}
        </div>
        <div className="mt-8">
          <StatusTimeline status={order.status} placedAt={order.date_created} log={log} />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="rounded-3xl border border-line bg-white p-5 sm:p-6">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold"><Receipt className="size-5 text-brand" /> Items</h2>
          <ul className="mt-4 divide-y divide-line">
            {items.map((i) => (
              <li key={i.id} className="flex items-center gap-4 py-3">
                <Link href={`/shop/p/${idSlug(i.product_id, i.product_name)}`} className="size-16 shrink-0 overflow-hidden rounded-2xl bg-mist">
                  <Img src={i.image_path ?? ""} alt="" className="size-full" />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link href={`/shop/p/${idSlug(i.product_id, i.product_name)}`} className="line-clamp-1 font-semibold hover:text-brand">{i.product_name}</Link>
                  <p className="text-[12px] text-muted">{i.seller_name} · {formatINR(i.price)} × {i.quantity}</p>
                  {order.status === 4 && <Link href={`/shop/p/${idSlug(i.product_id, i.product_name)}#reviews`} className="text-[12px] font-semibold text-brand">Rate & review</Link>}
                  {returnOf(i.id) && (
                    <p className="mt-1 inline-flex items-center gap-1.5 text-[12px]">
                      <Undo2 className="size-3.5 text-brand" /> Return · <Badge tone={RETURN_TONE[returnOf(i.id)!.status]}>{RETURN_LABEL[returnOf(i.id)!.status]}</Badge>
                    </p>
                  )}
                </div>
                <p className="font-semibold tabular-nums">{formatINR(i.total)}</p>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-2 border-t border-dashed border-line pt-4 text-[14px]">
            <div className="flex justify-between"><dt className="text-muted">Items</dt><dd className="tabular-nums">{formatINR(itemsTotal)}</dd></div>
            {order.total_amount - itemsTotal !== 0 && (
              <div className="flex justify-between">
                <dt className="text-muted">{order.total_amount > itemsTotal ? "Delivery & fees" : "Discounts"}</dt>
                <dd className={`tabular-nums ${order.total_amount < itemsTotal ? "text-ok" : ""}`}>{order.total_amount < itemsTotal ? "− " : ""}{formatINR(Math.abs(order.total_amount - itemsTotal))}</dd>
              </div>
            )}
            {parcels.length > 0 && (
              <div className="rounded-xl border border-line p-3">
                <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-faint"><Truck className="size-3.5" /> Delivery by seller</p>
                {parcels.map((g, k) => (
                  <div key={k} className="flex justify-between gap-3 text-[12.5px]">
                    <span className="min-w-0 truncate text-muted">{g.seller_name} · {g.rule}{g.eta_days ? ` · ${g.eta_days} days` : ""}</span>
                    <span className="shrink-0 tabular-nums">{Number(g.charge) ? formatINR(g.charge) : "Free"}</span>
                  </div>
                ))}
              </div>
            )}
            {order.notes && <p className="rounded-xl bg-mist px-3 py-2 text-[12px] text-muted">{order.notes}</p>}
            <div className="flex justify-between pt-1 text-base"><dt className="font-semibold">Order total</dt><dd className="font-display text-xl font-extrabold tabular-nums">{formatINR(order.total_amount)}</dd></div>
          </dl>
          <div className="mt-4">
            <ReturnPanel
              code={order.code}
              items={items.map((i) => ({
                order_item_id: i.order_item_id,
                product_name: i.product_name,
                seller_name: i.seller_name,
                quantity: Number(i.quantity),
                price: Number(i.price),
                image_path: i.image_path,
                can_return: i.can_return,
                reason_blocked: i.reason_blocked,
                last_day: i.last_day,
                window_days: i.window_days,
              }))}
            />
          </div>
          {returns.length > 0 && (
            <div className="mt-4 rounded-2xl border border-line p-4">
              <p className="flex items-center gap-2 text-[13px] font-semibold"><Undo2 className="size-4 text-brand" /> Your returns</p>
              <ul className="mt-2 space-y-2">
                {returns.map((r) => (
                  <li key={r.id} className="flex items-start justify-between gap-3 text-[13px]">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{r.quantity} × {r.product_name}</span>
                      <span className="text-[12px] text-muted">
                        {r.reason.replace(/_/g, " ")} · asked {formatDate(r.created_at)} · refund {formatINR(r.refund_amount)}
                        {r.seller_note ? ` · “${r.seller_note}”` : ""}
                      </span>
                    </span>
                    <Badge tone={RETURN_TONE[r.status]}>{RETURN_LABEL[r.status]}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <div className="space-y-6">
          <section className="rounded-3xl border border-line bg-white p-5">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold"><MapPin className="size-5 text-brand" /> Delivery</h2>
            {order.customer_name && order.recipient_name && order.customer_name !== order.recipient_name && (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-[12px] font-semibold text-brand"><Gift className="size-3.5" /> Delivering to someone else</p>
            )}
            <p className="mt-2 text-sm font-semibold">{order.recipient_name}</p>
            <p className="text-[13px] leading-relaxed text-muted">{order.delivery_address}</p>
            <p className="mt-1 text-[13px] text-muted">{order.recipient_phone}</p>
          </section>
          <section className="rounded-3xl border border-line bg-white p-5">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold"><CreditCard className="size-5 text-brand" /> Payment</h2>
            <p className="mt-2 text-sm">{order.payment_method === "cod" ? "Cash on Delivery" : order.payment_method === "razorpay" ? "Razorpay (UPI / card)" : (order.payment_method ?? "—").toUpperCase()}</p>
            <Badge tone={order.payment_status === "paid" ? "ok" : "warn"} className="mt-2">{order.payment_status === "paid" ? "Paid" : "Payment pending"}</Badge>
          </section>
          <Link href={`/support?order=${order.code}#contact`} className="flex items-center gap-3 rounded-3xl bg-mist p-5 transition hover:bg-mist-2">
            <LifeBuoy className="size-6 text-brand" />
            <span>
              <span className="block font-semibold">Need help with this order?</span>
              <span className="text-[13px] text-muted">Returns, delivery or anything else — a person replies within 2 hours.</span>
            </span>
          </Link>
        </div>
      </div>
    </div>
  );
}
