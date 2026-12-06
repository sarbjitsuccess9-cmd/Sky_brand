import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, CreditCard, MapPin, Phone, Truck, User } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { OrderStatusBadge, PageHeader, Panel } from "@/features/engine/shared/ui";
import { getMyOrder } from "@/features/engine/orders/queries";
import { OrderActions } from "@/features/engine/orders/OrderActions";
import { NEXT_STATUS, statusLabel } from "@/features/orders/status";
import { Badge, Img } from "@/components/ui/Bits";
import { formatDate, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { billedMap } from "@/features/invoicing/orders";

export const metadata = { title: "Order" };

const FLOW = [0, 1, 2, 3, 4];

export default async function OrderDetailPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const { me } = await getEngine();
  const o = await getMyOrder(me.id, decodeURIComponent(code));
  if (!o) notFound();
  const mine = o.items.filter((i) => i.mine);
  const mixed = mine.length !== o.items.length;
  const myTotal = mine.reduce((n, i) => n + Number(i.total), 0);
  const closed = o.status >= 5;
  const bill = (await billedMap({ role: "entrepreneur", id: me.id }, [o.id])).get(o.id);

  return (
    <>
      <Link href="/engine/orders" className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> All orders
      </Link>
      <PageHeader
        eyebrow={`Placed ${formatDate(o.date_created, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}`}
        title={`Order ${o.code}`}
        actions={
          <>
            {bill ? (
              <Link href={`/engine/invoices/${bill.invoiceId}`} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand/10 px-4 text-[13px] font-semibold text-brand">Billed · {bill.invoiceNo ?? "draft"}</Link>
            ) : o.status !== 5 ? (
              <Link href={`/engine/invoices/new?orders=${o.id}`} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Invoice</Link>
            ) : null}
            <OrderStatusBadge status={o.status} />
          </>
        }
      />

      {/* Progress */}
      <div className="mb-5 rounded-2xl border border-line bg-white p-5">
        {closed ? (
          <p className="text-[14px] font-semibold text-sale">This order was {statusLabel(o.status).toLowerCase()}.</p>
        ) : (
          <ol className="grid grid-cols-5 gap-2">
            {FLOW.map((s) => {
              const done = o.status >= s;
              return (
                <li key={s} className="text-center">
                  <div className={cn("h-1.5 rounded-full", done ? "bg-gradient-to-r from-brand to-glow" : "bg-mist-2")} />
                  <p className={cn("mt-2 text-[11px] font-semibold sm:text-[12px]", done ? "text-ink" : "text-faint")}>{statusLabel(s)}</p>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_360px] [&>*]:min-w-0">
        <div className="space-y-5">
          <Panel title={`Items (${mine.length})`} description={mixed ? "This order also contains items from other sellers; only yours are shown." : undefined} bodyClass="p-0">
            <ul className="divide-y divide-line">
              {mine.map((i) => (
                <li key={i.id} className="flex items-center gap-3 px-5 py-3">
                  <Img src={i.image_path ?? ""} alt="" className="size-14 shrink-0 rounded-xl bg-mist" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold">{i.product_name}</p>
                    <p className="text-[12px] text-muted">
                      {i.quantity} × {formatINR(i.price)}
                    </p>
                  </div>
                  <p className="font-semibold tabular-nums">{formatINR(i.total)}</p>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between border-t border-line px-5 py-4">
              <span className="text-[13px] text-muted">Your share{mixed ? "" : " (order total incl. shipping " + formatINR(o.total_amount) + ")"}</span>
              <span className="font-display text-xl font-bold tabular-nums">{formatINR(myTotal)}</span>
            </div>
          </Panel>

          <Panel title="History">
            {o.log.length ? (
              <ol className="relative space-y-4 border-l border-line pl-5">
                {o.log.map((l, i) => (
                  <li key={i} className="relative">
                    <span className="absolute -left-[27px] top-0.5 grid size-3.5 place-items-center rounded-full bg-brand ring-4 ring-white" />
                    <p className="text-[14px] font-semibold">{/^\d+$/.test(l.status) ? statusLabel(Number(l.status)) : l.status}</p>
                    <p className="text-[12px] text-muted">{formatDate(l.date_created, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</p>
                    {l.notes && <p className="mt-1 text-[13px] text-ink/80">{l.notes}</p>}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="flex items-center gap-2 text-[13px] text-muted">
                <CheckCircle2 className="size-4 text-ok" /> Order placed {formatDate(o.date_created)}. Status changes you make will be logged here.
              </p>
            )}
          </Panel>
        </div>

        <div className="space-y-5">
          <Panel title="Next step">
            {mixed ? (
              <p className="text-[13px] text-muted">Mixed-seller orders are fulfilled by Sky operations. Pack your items when the pickup request arrives.</p>
            ) : (
              <OrderActions code={o.code} next={NEXT_STATUS[o.status] ?? []} tracking={o.tracking_id} />
            )}
          </Panel>
          <Panel title="Customer">
            <ul className="space-y-3 text-[13.5px]">
              <li className="flex gap-2.5"><User className="mt-0.5 size-4 shrink-0 text-faint" /> {o.recipient_name || o.customer_name}</li>
              <li className="flex gap-2.5"><Phone className="mt-0.5 size-4 shrink-0 text-faint" /> {o.recipient_phone || o.customer_mobile || "—"}</li>
              <li className="flex gap-2.5"><MapPin className="mt-0.5 size-4 shrink-0 text-faint" /> {o.delivery_address}</li>
              <li className="flex gap-2.5">
                <CreditCard className="mt-0.5 size-4 shrink-0 text-faint" />
                <span className="uppercase">{o.payment_method}</span>
                <Badge tone={o.payment_status === "paid" ? "ok" : "warn"}>{o.payment_status}</Badge>
              </li>
              {o.tracking_id && (
                <li className="flex gap-2.5"><Truck className="mt-0.5 size-4 shrink-0 text-faint" /> <span className="font-mono">{o.tracking_id}</span></li>
              )}
            </ul>
          </Panel>
        </div>
      </div>
    </>
  );
}
