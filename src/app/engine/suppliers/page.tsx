import { Mail, MapPin, Phone, Star, Truck } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader, Panel, td, th } from "@/features/engine/shared/ui";
import { listPurchaseOrders, listSuppliers, parseLines, PO_NEXT } from "@/features/engine/suppliers/queries";
import { advancePOAction } from "@/features/engine/suppliers/actions";
import { NewPOButton, SupplierSheetButton } from "@/features/engine/suppliers/SupplierUI";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { formatDate, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Suppliers" };

const PO_TONE = { draft: "muted", sent: "brand", acknowledged: "warn", received: "ok", cancelled: "sale" } as const;
const NEXT_LABEL = { draft: "Send", sent: "Mark acknowledged", acknowledged: "Mark received" } as const;
const KIND_LABEL = { supplier: "Supplier", manufacturer: "Manufacturer", wholesaler: "Wholesaler", logistics: "Logistics", service: "Service" } as const;

export default async function SuppliersPage() {
  const { me } = await getEngine();
  const [suppliers, pos] = await Promise.all([listSuppliers(me.id), listPurchaseOrders(me.id)]);
  const open = pos.filter((p) => p.status === "sent" || p.status === "acknowledged");
  return (
    <>
      <PageHeader
        eyebrow="Run · Suppliers"
        title="Suppliers & vendors"
        description="Everyone who makes, supplies or ships for you — with purchase orders you can track from draft to delivery."
        actions={
          <>
            <NewPOButton suppliers={suppliers.filter((s) => s.status !== "paused").map((s) => ({ id: s.id, name: s.name }))} />
            <SupplierSheetButton />
          </>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Partners", suppliers.length],
          ["Active", suppliers.filter((s) => s.status === "active").length],
          ["Open POs", open.length],
          ["Open PO value", formatINR(open.reduce((n, p) => n + Number(p.total), 0))],
        ].map(([l, v]) => (
          <div key={String(l)} className="rounded-2xl border border-line bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-faint">{l}</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums">{v}</p>
          </div>
        ))}
      </div>

      {suppliers.length === 0 ? (
        <EmptyState icon={<Truck className="size-5" />} title="Add the people who build with you" body="Makers, wholesalers, couriers — keep their contacts, terms and orders in one place." action={<SupplierSheetButton />} />
      ) : (
        <div className="mb-5 grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {suppliers.map((s) => (
            <article key={s.id} className="group rounded-2xl border border-line bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-card">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand to-night-3 font-display text-lg font-bold text-white">
                    {s.name.slice(0, 1)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{s.name}</p>
                    <p className="truncate text-[12px] text-muted">
                      {KIND_LABEL[s.kind]} · {s.category ?? "General"}
                    </p>
                  </div>
                </div>
                <SupplierSheetButton supplier={s} />
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Badge tone={s.status === "active" ? "ok" : s.status === "onboarding" ? "warn" : "muted"}>{s.status}</Badge>
                {s.payment_terms && <Badge tone="muted">{s.payment_terms}</Badge>}
                {s.rating !== null && (
                  <span className="inline-flex items-center gap-1 text-[12px] font-semibold">
                    <Star className="size-3.5 fill-gold text-gold" /> {Number(s.rating).toFixed(1)}
                  </span>
                )}
              </div>
              <ul className="mt-4 space-y-1.5 text-[13px] text-muted">
                {s.contact_name && <li className="truncate font-medium text-ink">{s.contact_name}</li>}
                {s.phone && <li className="flex items-center gap-2"><Phone className="size-3.5" /> {s.phone}</li>}
                {s.email && <li className="flex items-center gap-2 truncate"><Mail className="size-3.5" /> {s.email}</li>}
                {s.city && <li className="flex items-center gap-2"><MapPin className="size-3.5" /> {s.city}</li>}
              </ul>
              <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-[12px] text-muted">
                <span>{s.po_count} purchase orders</span>
                <span className="font-semibold text-ink">{formatINR(s.po_value)}</span>
              </div>
            </article>
          ))}
        </div>
      )}

      <Panel title="Purchase orders" description="Draft → sent → acknowledged → received." bodyClass="p-0">
        {pos.length === 0 ? (
          <p className="p-5 text-[14px] text-muted">No purchase orders yet. Create one to order stock from a supplier.</p>
        ) : (
          <div className="overflow-x-auto px-5">
            <table className="w-full min-w-[720px]">
              <thead>
                <tr className="border-b border-line">
                  <th className={th}>Reference</th>
                  <th className={th}>Supplier</th>
                  <th className={th}>Items</th>
                  <th className={th}>Expected</th>
                  <th className={th}>Status</th>
                  <th className={cn(th, "text-right")}>Total</th>
                  <th className={th} />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {pos.map((p) => {
                  const lines = parseLines(p.items_json);
                  const next = PO_NEXT[p.status];
                  return (
                    <tr key={p.id}>
                      <td className={cn(td, "font-mono font-semibold")}>{p.reference}</td>
                      <td className={td}>{p.supplier_name}</td>
                      <td className={cn(td, "max-w-[240px] truncate text-muted")}>{lines.map((l) => `${l.qty} × ${l.item}`).join(", ")}</td>
                      <td className={cn(td, "text-muted")}>{formatDate(p.expected_date)}</td>
                      <td className={td}><Badge tone={PO_TONE[p.status]}>{p.status}</Badge></td>
                      <td className={cn(td, "text-right font-semibold tabular-nums")}>{formatINR(p.total)}</td>
                      <td className={cn(td, "text-right")}>
                        <div className="flex justify-end gap-1.5">
                          {next && (
                            <form action={advancePOAction}>
                              <input type="hidden" name="id" value={p.id} />
                              <button className="rounded-full bg-ink px-3 py-1.5 text-[12px] font-semibold text-white transition hover:bg-brand">
                                {NEXT_LABEL[p.status as keyof typeof NEXT_LABEL]}
                              </button>
                            </form>
                          )}
                          {p.status !== "received" && p.status !== "cancelled" && (
                            <form action={advancePOAction}>
                              <input type="hidden" name="id" value={p.id} />
                              <input type="hidden" name="to" value="cancelled" />
                              <button className="rounded-full px-3 py-1.5 text-[12px] font-semibold text-muted hover:bg-sale/5 hover:text-sale">Cancel</button>
                            </form>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
