import { notFound } from "next/navigation";
import { CheckCircle2, Circle, MapPin, Wrench } from "lucide-react";
import { requireRole } from "@/lib/session";
import { formatDate, formatINR } from "@/lib/format";
import { statusLabel } from "@/features/orders/status";
import { myOrder } from "@/features/mlm/queries";
import { PayButton } from "@/features/payments/components/PayButton";
import { CallbackButton, LiveChatButton } from "@/features/support/components/SupportActions";
import { Glass, PageTitle } from "@/features/mlm/components/ui";

export const metadata = { title: "Order" };

const STEPS = [0, 1, 2, 3, 4];

export default async function NetworkOrder({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ placed?: string }> }) {
  const s = await requireRole("network", "/network/orders");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const o = await myOrder(s.uid, Number(id));
  if (!o) notFound();
  const cancelled = o.status === 5 || o.status === 6;
  return (
    <>
      <PageTitle eyebrow={`Order ${o.code}`} title={sp.placed ? "Order placed —" : "Your order,"} accent={sp.placed ? "thank you." : "step by step."} />
      {o.paymentStatus !== "paid" && o.paymentMethod === "online" && !cancelled && (
        <Glass className="mb-5 flex flex-wrap items-center justify-between gap-3 border-glow/40 bg-glow/10">
          <div>
            <p className="font-display text-lg font-bold">Complete your payment</p>
            <p className="text-[13px] text-white/65">Commission of ₹{o.commission} reaches your uplines as soon as it&apos;s paid.</p>
          </div>
          <PayButton input={{ purpose: "mlm_order", refId: String(o.id), amount: o.total, description: `Sky network order ${o.code}` }} label={`Pay ${formatINR(o.total)}`} variant="light" />
        </Glass>
      )}
      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <Glass>
          <h2 className="font-display text-xl font-bold">Tracking</h2>
          {cancelled ? (
            <p className="mt-3 rounded-2xl bg-sale/15 p-4 text-red-300">{statusLabel(o.status)}</p>
          ) : (
            <ol className="mt-4 space-y-3">
              {STEPS.map((st) => {
                const done = o.status >= st;
                const log = o.log.find((l) => Number(l.status) === st);
                return (
                  <li key={st} className="flex gap-3">
                    {done ? <CheckCircle2 className="size-5 shrink-0 text-glow" /> : <Circle className="size-5 shrink-0 text-white/25" />}
                    <div>
                      <p className={done ? "font-semibold" : "text-white/45"}>{statusLabel(st)}</p>
                      {log && <p className="text-[12px] text-white/50">{formatDate(log.date_created)} · {log.notes}</p>}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          {o.tracking && <p className="mt-4 rounded-2xl bg-white/5 p-3 text-[13px]">Courier tracking ID: <b className="font-mono">{o.tracking}</b></p>}
          {o.services.length > 0 && (
            <div className="mt-6">
              <h3 className="flex items-center gap-2 font-display text-lg font-bold">
                <Wrench className="size-5 text-glow" /> Service progress
              </h3>
              <ul className="mt-3 space-y-2">
                {o.services.map((sv) => (
                  <li key={sv.id} className="rounded-2xl bg-white/5 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold">{sv.item_name}</p>
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${sv.status === "done" ? "bg-emerald-400/20 text-emerald-300" : sv.status === "cancelled" ? "bg-sale/20 text-red-300" : "bg-amber-400/20 text-amber-200"}`}>
                        {sv.status.replace("_", " ")}
                      </span>
                    </div>
                    <p className="mt-1 text-[13px] text-white/65">{sv.step}</p>
                    {sv.note && <p className="text-[12px] text-white/45">{sv.note}</p>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Glass>
        <div className="space-y-5">
          <Glass>
            <h2 className="font-display text-xl font-bold">Items</h2>
            <ul className="mt-3 divide-y divide-white/10">
              {o.items.map((it) => (
                <li key={it.id} className="flex justify-between gap-3 py-2.5 text-[14px]">
                  <span>
                    {it.product_name} <span className="text-white/45">× {it.quantity}</span>
                  </span>
                  <span className="tabular-nums">{formatINR(Number(it.total))}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 flex justify-between border-t border-white/10 pt-3 font-display text-lg font-bold">
              <span>Total</span> <span>{formatINR(o.total)}</span>
            </p>
            <p className="mt-1 text-[12.5px] text-white/50">
              {o.paymentStatus === "paid" ? "Paid" : o.paymentMethod === "cod" ? "Pay on delivery" : "Payment pending"} ·{" "}
              {o.commission > 0 ? (o.commissioned ? `₹${o.commission} credited to your uplines` : `₹${o.commission} credits after payment`) : "no commission on repurchase"}
            </p>
          </Glass>
          <Glass>
            <h2 className="font-display text-lg font-bold">Delivering to</h2>
            <p className="mt-2 text-[14px]">
              {o.recipient} · {o.phone}
            </p>
            <p className="mt-1 flex gap-1 text-[13px] text-white/60">
              <MapPin className="mt-0.5 size-3.5 shrink-0" /> {o.address}
            </p>
          </Glass>
          <Glass className="bg-gradient-to-br from-brand/20 to-transparent">
            <h2 className="font-display text-lg font-bold">Something not right?</h2>
            <p className="mt-1 text-[13px] text-white/60">Your network support team knows your order — talk to them now.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <LiveChatButton topic="mlm" context={`order:${o.code}`} label="Chat now" />
              <CallbackButton topic="mlm" context={`order:${o.code}`} label="Call me" variant="outline" className="text-ink" />
            </div>
          </Glass>
        </div>
      </div>
    </>
  );
}
