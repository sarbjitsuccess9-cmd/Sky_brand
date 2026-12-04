"use client";

import { Input } from "@/components/ui/Form";
import { cn } from "@/lib/utils";
import type { OfferPayouts as P, Plan } from "../engine/types";
import { GroupCard, Hint } from "../ui/kit";
import { inr, type BizIntake } from "../ui/model";
import { Num } from "./ParamEditor";

function Opt({ label, help, value, onChange, suffix, step }: { label: string; help: string; value: number | undefined; onChange: (v: number | undefined) => void; suffix?: string; step?: number }) {
  return (
    <div className="rounded-2xl bg-mist p-3">
      <p className="text-[13px] font-bold">{label}</p>
      {value === undefined ? (
        <button type="button" onClick={() => onChange(0)} className="mt-1.5 inline-flex h-10 items-center rounded-full border-2 border-dashed border-brand/50 px-3.5 text-[13px] font-bold text-brand">Same as the plan. Tap to change</button>
      ) : (
        <div className="mt-1.5 flex items-center gap-2">
          <Num className="w-[120px]" value={value} min={0} step={step} suffix={suffix} onChange={(n) => onChange(n)} />
          <button type="button" onClick={() => onChange(undefined)} className="h-10 rounded-full px-3 text-[12.5px] font-bold text-muted underline">Use plan default</button>
        </div>
      )}
      <p className="mt-1 text-[12px] text-muted">{help}</p>
    </div>
  );
}

/** Different payouts for each pack (a bigger pack can pay more). Fields appear only for the bonuses the plan uses. */
export function OfferPayouts({ plan, intake, setIntake }: { plan: Plan; intake: BizIntake; setIntake: (f: (i: BizIntake) => BizIntake) => void }) {
  const has = (t: string) => plan.components.some((c) => c.type === t);
  const paid = intake.offers.filter((o) => o.kind !== "free" || o.price > 0);
  if (!paid.length || intake.offers.length < 1) return null;
  const upd = (id: string, patch: Partial<P>) => setIntake((i) => ({ ...i, offers: i.offers.map((o) => (o.id === id ? { ...o, payouts: { ...o.payouts, ...patch } } : o)) }));
  return (
    <GroupCard g="core" title="Different payouts for each pack">
      <p className="mb-3 text-[13.5px] text-muted">Optional. A ₹5,000 pack can pay more than a ₹2,500 pack. Leave a box on &ldquo;same as the plan&rdquo; if you do not need a difference.</p>
      <div className="space-y-4">
        {intake.offers.map((o) => (
          <div key={o.id} className={cn("rounded-2xl border-2 border-emerald-200 p-3.5")}>
            <b className="font-display text-[16px]">{o.name} <span className="font-sans text-[13px] font-semibold text-muted">{inr(o.price)}</span></b>
            <div className="mt-2.5 grid gap-2.5 md:grid-cols-2">
              <Opt label="Bonus to the person who invited them (₹)" help="Paid once when this pack is bought." value={o.payouts.directBonus} onChange={(v) => upd(o.id, { directBonus: v })} suffix="₹" step={50} />
              {has("binary") && <Opt label="₹ per pair or cycle when they hold this pack" help="Replaces the binary amount for people who joined with this pack." value={o.payouts.pairPayout} onChange={(v) => upd(o.id, { pairPayout: v })} suffix="₹" step={10} />}
              {has("spill") && <Opt label="₹ per spill member for holders of this pack" help="Put 0 and this pack earns no spill income." value={o.payouts.spillPayout} onChange={(v) => upd(o.id, { spillPayout: v })} suffix="₹" step={10} />}
              {has("retail") && <Opt label="Retail margin on repeat purchases (%)" help="What the inviter earns on this member's repeat purchases." value={o.payouts.repurchasePct} onChange={(v) => upd(o.id, { repurchasePct: v })} suffix="%" step={0.5} />}
              {(has("unilevel") || has("repurchase")) && (
                <div className="rounded-2xl bg-mist p-3 md:col-span-2">
                  <p className="text-[13px] font-bold">Level percentages for holders of this pack</p>
                  <Input className="mt-1.5 max-w-sm" placeholder="e.g. 10, 5, 3 (empty = same as the plan)" value={(o.payouts.levelPcts ?? []).join(", ")} onChange={(e) => { const l = e.target.value.split(",").map((x) => Number(x.trim())).filter((x) => Number.isFinite(x) && x >= 0 && x <= 100); upd(o.id, { levelPcts: e.target.value.trim() ? l : undefined }); }} />
                  <p className="mt-1 text-[12px] text-muted">Level 1, then level 2, and so on, separated by commas.</p>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      <Hint>Think of it as a price list for earning: the pack a member bought decides how much they are paid, not only the plan.</Hint>
    </GroupCard>
  );
}
