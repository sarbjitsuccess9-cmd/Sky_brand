"use client";

import { useActionState, useMemo, useState } from "react";
import { Img } from "@/components/ui/Bits";
import { formatINR, toNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { savePricesAction, type PriceRow } from "./actions";
import { SubmitButton, useActionToast } from "../shared/client";

type Row = { id: number; name: string; image: string; price: string; mrp: string; cost: string; sold: number };

/** Editable price grid with live margin. Margin = (price − landed cost) ÷ price. */
export function PricingTable({ initial }: { initial: Row[] }) {
  const [rows, setRows] = useState(initial);
  const [state, action] = useActionState(savePricesAction, undefined);
  useActionToast(state);
  const set = (id: number, k: "price" | "mrp" | "cost", v: string) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, [k]: v } : r)));
  const dirty = useMemo(() => rows.filter((r, i) => r.price !== initial[i]?.price || r.mrp !== initial[i]?.mrp || r.cost !== initial[i]?.cost).length, [rows, initial]);
  const payload: PriceRow[] = rows.map((r) => ({ id: r.id, price: toNumber(r.price), mrp: toNumber(r.mrp) || toNumber(r.price), cost: r.cost.trim() === "" ? null : toNumber(r.cost) }));

  const summary = useMemo(() => {
    const withCost = rows.filter((r) => r.cost.trim() !== "" && toNumber(r.price) > 0);
    const avg = withCost.length ? withCost.reduce((n, r) => n + (toNumber(r.price) - toNumber(r.cost)) / toNumber(r.price), 0) / withCost.length : null;
    return { avg, priced: withCost.length };
  }, [rows]);

  return (
    <form action={action}>
      <input type="hidden" name="rows" value={JSON.stringify(payload)} />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Tile label="Average margin" value={summary.avg === null ? "—" : `${(summary.avg * 100).toFixed(1)}%`} hint={`${summary.priced} of ${rows.length} products have a cost`} />
        <Tile label="Healthy D2C margin" value="30%+" hint="After packaging, shipping & payment fees" />
        <Tile label="Unsaved changes" value={String(dirty)} hint={dirty ? "Save to update your store" : "Everything is saved"} />
      </div>
      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead className="bg-mist/60">
              <tr className="text-left text-[11px] font-semibold uppercase tracking-wider text-faint">
                <th className="px-4 py-3">Product</th>
                <th className="px-3 py-3">Landed cost ₹</th>
                <th className="px-3 py-3">Selling price ₹</th>
                <th className="px-3 py-3">MRP ₹</th>
                <th className="px-3 py-3">Discount</th>
                <th className="px-3 py-3">Profit / unit</th>
                <th className="px-4 py-3">Margin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => {
                const price = toNumber(r.price);
                const mrp = toNumber(r.mrp) || price;
                const cost = r.cost.trim() === "" ? null : toNumber(r.cost);
                const margin = cost !== null && price > 0 ? (price - cost) / price : null;
                const disc = mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
                const invalid = !(price > 0) || mrp < price;
                return (
                  <tr key={r.id} className={cn("transition", invalid && "bg-sale/5")}>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-3">
                        <Img src={r.image} alt="" className="size-10 shrink-0 rounded-lg bg-mist" />
                        <div className="min-w-0">
                          <p className="max-w-[240px] truncate text-[13.5px] font-semibold">{r.name}</p>
                          <p className="text-[11px] text-faint">{r.sold} sold</p>
                        </div>
                      </div>
                    </td>
                    {(["cost", "price", "mrp"] as const).map((k) => (
                      <td key={k} className="px-3 py-2.5">
                        <input
                          aria-label={`${k} for ${r.name}`}
                          inputMode="decimal"
                          value={r[k]}
                          placeholder={k === "cost" ? "Add cost" : ""}
                          onChange={(e) => set(r.id, k, e.target.value)}
                          className="h-9 w-28 rounded-lg border border-line bg-white px-2.5 text-[13.5px] tabular-nums outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10"
                        />
                      </td>
                    ))}
                    <td className="px-3 py-2.5 text-[13px] tabular-nums">{disc ? <span className="font-semibold text-ok">{disc}% off</span> : <span className="text-faint">—</span>}</td>
                    <td className="px-3 py-2.5 text-[13px] font-semibold tabular-nums">{cost !== null ? formatINR(price - cost) : <span className="font-normal text-faint">—</span>}</td>
                    <td className="px-4 py-2.5">
                      {margin === null ? (
                        <span className="text-[12px] text-faint">Add cost</span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-mist-2">
                            <div className={cn("h-full rounded-full", margin >= 0.3 ? "bg-ok" : margin >= 0.12 ? "bg-warn" : "bg-sale")} style={{ width: `${Math.max(0, Math.min(100, margin * 100))}%` }} />
                          </div>
                          <span className={cn("text-[13px] font-semibold tabular-nums", margin >= 0.3 ? "text-ok" : margin >= 0.12 ? "text-warn" : "text-sale")}>{(margin * 100).toFixed(1)}%</span>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <div className="sticky bottom-20 z-10 mt-4 flex justify-end lg:bottom-4">
        <div className="flex items-center gap-3 rounded-full bg-white/90 p-1.5 pl-4 shadow-lift backdrop-blur">
          <span className="text-[13px] text-muted">{dirty ? `${dirty} change${dirty > 1 ? "s" : ""}` : "No changes"}</span>
          <SubmitButton size="md">Save prices</SubmitButton>
        </div>
      </div>
    </form>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-2xl border border-line bg-white p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-faint">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold tabular-nums">{value}</p>
      <p className="text-[12px] text-muted">{hint}</p>
    </div>
  );
}
