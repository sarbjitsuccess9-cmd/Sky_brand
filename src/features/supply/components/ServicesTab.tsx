"use client";

import { useState } from "react";
import { Clock, Plus, ShieldCheck, Star, Zap } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { cn } from "@/lib/utils";
import { formatDate, formatINR } from "@/lib/format";
import { planAtLeast } from "@/features/home/planRank";
import { PayButton } from "@/features/payments/components/PayButton";
import { CallbackButton } from "@/features/support/components/SupportActions";
import { cancelServiceOrderAction, createServiceAction, markServiceOrderPendingAction, orderServiceAction, rateAction, toggleServiceAction, updateServiceOrderStatusAction } from "../actions";
import { SERVICE_CATEGORIES, type ServiceOrderRow, type ServiceRow } from "../types";
import { pretty, type Theme } from "./theme";
import { RateSheet, Spin, Stars, useRun } from "./hooks";

const STATUS_LABEL: Record<string, string> = { requested: "Requested", accepted: "Accepted", in_progress: "In progress", delivered: "Delivered", cancelled: "Cancelled" };
const PAY_LABEL: Record<string, string> = { unpaid: "Payment due", pending: "Team will call to collect", paid: "Paid", pay_after: "Pay after the job", refunded: "Refunded" };

export function ServicesTab({ services, orders, incoming, plan, t }: { services: ServiceRow[]; orders: ServiceOrderRow[]; incoming: ServiceOrderRow[]; plan: string; t: Theme }) {
  const { run, pending } = useRun();
  const [cat, setCat] = useState("");
  const [order, setOrder] = useState<ServiceRow | null>(null);
  const [qty, setQty] = useState(1);
  const [brief, setBrief] = useState("");
  const [listing, setListing] = useState(false);
  const [rate, setRate] = useState<ServiceRow | null>(null);
  const canAfter = planAtLeast(plan, "summit");
  const cats = [...new Set(services.map((s) => s.category))];
  const shown = services.filter((s) => !cat || s.category === cat);
  const mine = services.filter((s) => s.mine);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <button className={cat === "" ? t.chipOn : t.chip} onClick={() => setCat("")}>All services</button>
        {cats.map((c) => (
          <button key={c} className={cat === c ? t.chipOn : t.chip} onClick={() => setCat(c)}>{pretty(c)}</button>
        ))}
        <button className={cn(t.btnSm, "ml-auto")} onClick={() => setListing(true)}><Plus className="size-4" /> List your service</button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((s) => {
          const afterOk = s.payment_timing === "after" && s.provider_type === "sky" && canAfter;
          return (
            <article key={s.id} className={cn(t.card, "flex flex-col gap-2 p-4", s.status === "hidden" && "opacity-60")}>
              <div className="flex items-start justify-between gap-2">
                <span className={cn("grid size-10 place-items-center rounded-xl", t.accentBg)}><Zap className="size-5" /></span>
                <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-bold", s.provider_type === "sky" ? t.accentBg : t.soft)}>
                  {s.provider_type === "sky" ? <><ShieldCheck className="mr-1 inline size-3" />Sky Brand</> : s.mine ? "Your service" : s.provider_name}
                </span>
              </div>
              <h4 className={cn("font-display text-[15.5px] font-bold leading-snug", t.strong)}>{s.name}</h4>
              <p className={cn("line-clamp-3 text-[13px]", t.muted)}>{s.description}</p>
              <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
                <Stars avg={s.rating_avg} n={s.rating_n} className={t.strong} />
                {s.turnaround && <span className={cn("inline-flex items-center gap-1 text-[12px]", t.muted)}><Clock className="size-3" /> {s.turnaround}</span>}
              </div>
              <div className={cn("flex items-end justify-between gap-2 border-t pt-3", t.line)}>
                <div>
                  <p className={cn("font-display text-xl font-extrabold tabular-nums", t.strong)}>{formatINR(s.price)}</p>
                  <p className={cn("text-[11.5px]", t.muted)}>{s.unit} · {afterOk ? "pay after the job" : "pay before the job"} · +18% GST</p>
                </div>
                {s.mine ? (
                  <button className={t.btnSmOut} disabled={pending} onClick={() => run(() => toggleServiceAction(s.id))}>{s.status === "live" ? "Hide" : "Show"}</button>
                ) : (
                  <button className={t.btnSm} onClick={() => (setOrder(s), setQty(1), setBrief(""))}>Order</button>
                )}
              </div>
            </article>
          );
        })}
        {shown.length === 0 && <p className={cn("col-span-full py-8 text-center text-[14px]", t.muted)}>Nothing here yet.</p>}
      </div>

      <OrdersTable title="Your service orders" rows={orders} t={t} mode="buyer" />
      {(incoming.length > 0 || mine.length > 0) && <OrdersTable title="Orders for services you list" rows={incoming} t={t} mode="provider" />}

      <Sheet open={!!order} onClose={() => setOrder(null)} title={order ? `Order: ${order.name}` : ""}>
        {order && (
          <div className={cn("space-y-4 p-5", t.strong)}>
            <p className={cn("text-[14px]", t.muted)}>{order.description}</p>
            <label className="block text-[13px] font-semibold">
              Quantity ({order.unit})
              <input type="number" min={1} max={1000} value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))} className={cn(t.input, "mt-1")} />
            </label>
            <label className="block text-[13px] font-semibold">
              What should we know? (optional)
              <textarea value={brief} onChange={(e) => setBrief(e.target.value)} rows={4} maxLength={2000} placeholder="Your products, systems, deadlines…" className={cn(t.textarea, "mt-1")} />
            </label>
            <div className={cn("rounded-xl p-3 text-[13px]", t.soft)}>
              <p className="flex justify-between"><span>Service</span><b className="tabular-nums">{formatINR(order.price * qty)}</b></p>
              <p className="flex justify-between"><span>GST 18%</span><b className="tabular-nums">{formatINR(order.price * qty * 0.18)}</b></p>
              <p className="mt-1 flex justify-between border-t pt-1 text-[14px]"><span>Total</span><b className="tabular-nums">{formatINR(order.price * qty * 1.18)}</b></p>
              <p className={cn("mt-2 text-[12.5px]", t.muted)}>
                {order.payment_timing === "after" && order.provider_type === "sky" && canAfter
                  ? "Pay after the job is done — included in your plan."
                  : order.payment_timing === "after" && order.provider_type === "sky"
                    ? "Pay-after is for Summit plans and above. You'll pay before the job starts."
                    : "You pay before the job starts."}
              </p>
            </div>
            <button
              className={cn(t.btn, "w-full")}
              disabled={pending}
              onClick={() => run(() => orderServiceAction({ service_id: order.id, qty, brief }), () => setOrder(null))}
            >
              <Spin on={pending} /> Place order
            </button>
            <CallbackButton topic={`service:${order.slug}`} label="Talk to us first" className="w-full" />
          </div>
        )}
      </Sheet>

      <ListService open={listing} onClose={() => setListing(false)} t={t} />
      <RateSheet
        key={rate?.id ?? 0}
        open={!!rate}
        onClose={() => setRate(null)}
        title={rate ? `Rate ${rate.name}` : ""}
        initial={rate?.my_stars}
        t={t}
        busy={pending}
        onSubmit={(stars, comment) => rate && run(() => rateAction({ type: "service", id: rate.id, stars, comment }), () => setRate(null))}
      />
      {orders.some((o) => o.status !== "cancelled") && (
        <div className="flex flex-wrap gap-2">
          {[...new Map(orders.filter((o) => o.status !== "cancelled").map((o) => [o.service_id, o])).values()].map((o) => {
            const s = services.find((x) => x.id === o.service_id);
            return s && !s.mine ? (
              <button key={o.service_id} className={t.btnSmOut} onClick={() => setRate(s)}><Star className="size-3.5" /> Rate “{s.name}”{s.my_stars ? ` (${s.my_stars}★)` : ""}</button>
            ) : null;
          })}
        </div>
      )}
    </div>
  );
}

function OrdersTable({ title, rows, t, mode }: { title: string; rows: ServiceOrderRow[]; t: Theme; mode: "buyer" | "provider" }) {
  const { run, pending } = useRun();
  const NEXT: Record<string, string> = { requested: "accepted", accepted: "in_progress", in_progress: "delivered" };
  return (
    <section className={cn(t.card, "p-4 sm:p-5")}>
      <h3 className={cn("font-display text-[16px] font-bold", t.strong)}>{title}</h3>
      {rows.length === 0 ? (
        <p className={cn("mt-2 text-[13.5px]", t.muted)}>{mode === "buyer" ? "Order a service above and track it here." : "When another member orders one of your services, it shows up here."}</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-[13.5px]">
            <thead>
              <tr className={cn("text-left text-[11px] uppercase tracking-wider", t.faint)}>
                <th className="py-2 pr-3">Service</th><th className="pr-3">{mode === "buyer" ? "By" : "Buyer"}</th><th className="pr-3">Amount</th><th className="pr-3">Status</th><th className="pr-3">Payment</th><th />
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id} className={cn("border-t align-middle", t.line, t.strong)}>
                  <td className="py-2.5 pr-3"><p className="font-medium">{o.service_name}</p><p className={cn("text-[11.5px]", t.muted)}>#{o.id} · {formatDate(o.created_at)} · qty {o.qty}</p></td>
                  <td className="pr-3">{o.counterparty}</td>
                  <td className="pr-3 tabular-nums">{formatINR(o.amount * 1.18)}</td>
                  <td className="pr-3"><span className={cn("rounded-full px-2.5 py-0.5 text-[11.5px] font-bold", o.status === "delivered" ? t.ok : o.status === "cancelled" ? t.bad : t.soft)}>{STATUS_LABEL[o.status]}</span></td>
                  <td className="pr-3 text-[12.5px]">{PAY_LABEL[o.payment_status]}</td>
                  <td className="py-2 text-right">
                    <div className="flex justify-end gap-1.5">
                      {mode === "buyer" && o.payment_status === "unpaid" && o.status !== "cancelled" && (
                        <PayButton
                          size="sm"
                          label="Pay now"
                          input={{ purpose: "automation_service", refId: String(o.id), amount: o.amount, gstPercent: 18, description: `Automation service — ${o.service_name}` }}
                          onDone={(r) => r === "offline" && run(() => markServiceOrderPendingAction(o.id))}
                        />
                      )}
                      {mode === "buyer" && o.status === "requested" && o.payment_status !== "paid" && (
                        <button className={t.btnSmOut} disabled={pending} onClick={() => run(() => cancelServiceOrderAction(o.id))}>Cancel</button>
                      )}
                      {mode === "provider" && NEXT[o.status] && (
                        <button className={t.btnSm} disabled={pending} onClick={() => run(() => updateServiceOrderStatusAction(o.id, NEXT[o.status]!))}>Mark {STATUS_LABEL[NEXT[o.status]!]!.toLowerCase()}</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ListService({ open, onClose, t }: { open: boolean; onClose: () => void; t: Theme }) {
  const { run, pending } = useRun();
  const [f, setF] = useState({ name: "", category: "operations", description: "", price: "", unit: "one-time", payment_timing: "before" as "before" | "after", turnaround: "" });
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  return (
    <Sheet open={open} onClose={onClose} title="List your own service">
      <form
        className={cn("space-y-3 p-5", t.strong)}
        onSubmit={(e) => {
          e.preventDefault();
          run(() => createServiceAction({ ...f, price: Number(f.price) }), onClose);
        }}
      >
        <p className={cn("text-[13.5px]", t.muted)}>Other members can order it from this catalogue. You set the price and whether the buyer pays before or after the job.</p>
        <input required value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Service name — e.g. Bulk labelling & packing" className={t.input} aria-label="Service name" />
        <div className="grid grid-cols-2 gap-2">
          <select value={f.category} onChange={(e) => set("category", e.target.value)} className={t.input} aria-label="Category">
            {SERVICE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{pretty(c)}</option>
            ))}
          </select>
          <input value={f.turnaround} onChange={(e) => set("turnaround", e.target.value)} placeholder="Turnaround, e.g. 3 days" className={t.input} aria-label="Turnaround" />
        </div>
        <textarea value={f.description} onChange={(e) => set("description", e.target.value)} rows={4} maxLength={2000} placeholder="What exactly will you do?" className={t.textarea} aria-label="Description" />
        <div className="grid grid-cols-2 gap-2">
          <input required type="number" min={1} step="0.01" value={f.price} onChange={(e) => set("price", e.target.value)} placeholder="Price ₹" className={t.input} aria-label="Price" />
          <input value={f.unit} onChange={(e) => set("unit", e.target.value)} placeholder="per month / one-time" className={t.input} aria-label="Unit" />
        </div>
        <label className="block text-[13px] font-semibold">
          Payment
          <select value={f.payment_timing} onChange={(e) => set("payment_timing", e.target.value)} className={cn(t.input, "mt-1")}>
            <option value="before">Buyer pays before the job</option>
            <option value="after">Buyer pays after the job (only Sky services can use this)</option>
          </select>
        </label>
        <button className={cn(t.btn, "w-full")} disabled={pending}><Spin on={pending} /> Publish service</button>
      </form>
    </Sheet>
  );
}
