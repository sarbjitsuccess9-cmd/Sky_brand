"use client";

import { useActionState, useState } from "react";
import { Globe2, MapPin, Plus, Trash2, Truck } from "lucide-react";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { Card } from "../../ui/kit";
import { SubmitBtn, useActionToast } from "../../ui/client";
import { INDIAN_STATES, type RateRow, type RegionRow } from "../../regions";
import { saveRatesAction, saveRegionsAction } from "../actions";

/** Where a product (or the whole store, productId 0) can be seen. Toggle off "everywhere" to pick states/cities. */
export function RegionEditor({ productId, initial, title = "Who can see it", subtitle }: { productId: number; initial: RegionRow[]; title?: string; subtitle?: string }) {
  const [state, action] = useActionState(saveRegionsAction, undefined);
  useActionToast(state);
  const [everywhere, setEverywhere] = useState(initial.length === 0);
  const [rows, setRows] = useState<RegionRow[]>(initial);
  const [st, setSt] = useState<string>("Maharashtra");
  const [city, setCity] = useState("");

  const add = () => {
    const key = `${st}|${city.trim().toLowerCase()}`;
    if (rows.some((r) => `${r.state}|${r.city.toLowerCase()}` === key)) return;
    setRows((r) => [...r, { state: st, city: city.trim() }]);
    setCity("");
  };

  return (
    <Card title={title} subtitle={subtitle ?? "Limit a product to the states or cities you can serve."}>
      <form action={action} className="space-y-4">
        <input type="hidden" name="product_id" value={productId} />
        <input type="hidden" name="regions" value={JSON.stringify(everywhere ? [] : rows)} />
        <label className="flex items-center justify-between gap-3 [--lq-checked:var(--phoenix-primary)]">
          <span className="flex items-center gap-2.5">
            <Globe2 className="ph-primary size-5" />
            <span>
              <span className="ph-strong block text-[13.5px] font-bold">Visible everywhere in India</span>
              <span className="ph-muted block text-[12px]">{everywhere ? "Any buyer can find and order it." : `Only ${rows.length || "selected"} region${rows.length === 1 ? "" : "s"}.`}</span>
            </span>
          </span>
          <LiquidToggle checked={everywhere} onChange={setEverywhere} label="Visible everywhere" />
        </label>

        {!everywhere && (
          <>
            <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <select value={st} onChange={(e) => setSt(e.target.value)} className="ph-input" aria-label="State">
                {INDIAN_STATES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <input value={city} onChange={(e) => setCity(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())} className="ph-input" placeholder="City (optional = whole state)" aria-label="City" />
              <button type="button" onClick={add} className="ph-btn ph-btn-soft-primary">
                <Plus className="size-4" /> Add
              </button>
            </div>
            <ul className="flex flex-wrap gap-2">
              {rows.length === 0 && <li className="ph-muted text-[12.5px]">Add at least one state — otherwise nobody will see it.</li>}
              {rows.map((r, i) => (
                <li key={`${r.state}-${r.city}`} className="ph-badge ph-badge-primary !normal-case !text-[12px]">
                  <MapPin className="size-3.5" />
                  {r.city ? `${r.city}, ${r.state}` : r.state}
                  <button type="button" onClick={() => setRows((xs) => xs.filter((_, j) => j !== i))} aria-label={`Remove ${r.city || r.state}`} className="ml-0.5 opacity-70 hover:opacity-100">
                    ×
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <SubmitBtn variant="secondary" size="sm">Save regions</SubmitBtn>
      </form>
    </Card>
  );
}

const blank = (): RateRow => ({ state: "", city: "", charge: 0, free_over: null, eta_days: null });

/** Courier charges. For a product (productId > 0) the first row without state/city is its default charge. */
export function RatesEditor({
  productId,
  initial,
  title = "Courier charges",
  subtitle,
  storeDefault,
}: {
  productId: number;
  initial: RateRow[];
  title?: string;
  subtitle?: string;
  storeDefault?: string;
}) {
  const [state, action] = useActionState(saveRatesAction, undefined);
  useActionToast(state);
  const [rows, setRows] = useState<RateRow[]>(initial);
  const set = (i: number, patch: Partial<RateRow>) => setRows((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <Card title={title} subtitle={subtitle ?? "Charge more for far cities, less (or nothing) nearby. Most specific rule wins."}>
      <form action={action} className="space-y-3">
        <input type="hidden" name="product_id" value={productId} />
        <input type="hidden" name="rates" value={JSON.stringify(rows)} />
        {storeDefault && (
          <p className="ph-surface flex items-center gap-2 rounded-2xl px-3 py-2 text-[12.5px]">
            <Truck className="ph-primary size-4" /> Without a rule below, your store default applies: <b className="ph-strong">{storeDefault}</b>
          </p>
        )}
        <div className="space-y-2">
          {rows.length === 0 && <p className="ph-muted text-[12.5px]">No special rules yet.</p>}
          {rows.map((r, i) => (
            <div key={i} className="ph-surface grid grid-cols-2 gap-2 rounded-2xl p-2.5 sm:grid-cols-[1.3fr_1.1fr_.8fr_.9fr_.7fr_auto] sm:items-end">
              <label className="block">
                <span className="ph-label">State</span>
                <select value={r.state} onChange={(e) => set(i, { state: e.target.value })} className="ph-input">
                  <option value="">{productId ? "Any (default)" : "Any state"}</option>
                  {INDIAN_STATES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="ph-label">City</span>
                <input value={r.city} onChange={(e) => set(i, { city: e.target.value })} className="ph-input" placeholder="Any city" />
              </label>
              <label className="block">
                <span className="ph-label">Charge ₹</span>
                <input inputMode="decimal" value={String(r.charge)} onChange={(e) => set(i, { charge: Number(e.target.value) || 0 })} className="ph-input" />
              </label>
              <label className="block">
                <span className="ph-label">Free over ₹</span>
                <input
                  inputMode="decimal"
                  value={r.free_over === null ? "" : String(r.free_over)}
                  onChange={(e) => set(i, { free_over: e.target.value === "" ? null : Number(e.target.value) || 0 })}
                  className="ph-input"
                  placeholder="—"
                />
              </label>
              <label className="block">
                <span className="ph-label">Days</span>
                <input
                  inputMode="numeric"
                  value={r.eta_days === null ? "" : String(r.eta_days)}
                  onChange={(e) => set(i, { eta_days: e.target.value === "" ? null : Math.round(Number(e.target.value)) || 0 })}
                  className="ph-input"
                  placeholder="—"
                />
              </label>
              <button type="button" onClick={() => setRows((xs) => xs.filter((_, j) => j !== i))} className="ph-btn ph-btn-soft-danger ph-btn-icon self-end" aria-label="Remove rule">
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setRows((xs) => [...xs, blank()])} className="ph-btn ph-btn-phoenix ph-btn-sm">
            <Plus className="size-4" /> Add a rule
          </button>
          <SubmitBtn variant="secondary" size="sm">Save courier charges</SubmitBtn>
        </div>
      </form>
    </Card>
  );
}
