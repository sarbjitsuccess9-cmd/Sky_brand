"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Loader2, Megaphone, Rocket, Sparkles, Trash2 } from "lucide-react";
import { motion } from "motion/react";
import { PayButton } from "@/features/payments/components/PayButton";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import { cancelPromotionAction, createPromotionAction } from "../promo-actions";
import { slotLabel } from "../types";
import type { MyProduct } from "../promo";
import type { PriceRow, PromotionRow } from "../queries";

const field = "h-11 w-full rounded-xl border border-black/10 bg-transparent px-3 text-[14px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 dark:border-white/15";
const lab = "block text-[11px] font-semibold uppercase tracking-wider opacity-60";
const inr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

type Props = {
  prices: PriceRow[];
  multipliers: Record<string, number>;
  products: MyProduct[];
  categories: { id: number; name: string }[];
  free: { plan: string; included: number; left: number };
  brandViews: number;
};

export function PromoBuilder({ prices, multipliers, products, categories, free, brandViews }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, start] = useTransition();
  const [targetType, setTargetType] = useState<"brand" | "product">("brand");
  const [productId, setProductId] = useState(products[0]?.id ?? 0);
  const slots = prices.filter((p) => p.target_types.split(",").includes(targetType));
  const [slot, setSlot] = useState(slots[0]?.slot ?? "");
  const [scope, setScope] = useState<"global" | "category" | "state" | "city" | "country">("global");
  const [scopeValue, setScopeValue] = useState("");
  const [days, setDays] = useState(7);
  const [pending, setPending] = useState<{ id: number; payable: number } | null>(null);

  const price = slots.find((p) => p.slot === slot) ?? slots[0];
  const calc = useMemo(() => {
    if (!price) return null;
    const m = multipliers[scope] ?? 1;
    const perDay = Math.round(Number(price.price_per_day) * m * 100) / 100;
    const d = Math.min(price.max_days, Math.max(price.min_days, days));
    const freeDays = Math.min(d, free.left);
    const dv = targetType === "brand" ? brandViews : products.find((p) => p.id === productId)?.dv ?? 0;
    const reach = Math.round(d * Math.max(30, dv) * (price.weight / 20) / 10) * 10;
    return { perDay, d, freeDays, payable: Math.round(perDay * (d - freeDays) * 100) / 100, reach };
  }, [price, scope, days, free.left, targetType, brandViews, products, productId, multipliers]);

  const go = () =>
    start(async () => {
      if (!price || !calc) return;
      const r = await createPromotionAction({ targetType, targetId: targetType === "brand" ? 0 : productId, slot: price.slot, scope, scopeValue: scope === "category" ? scopeValue : scopeValue, days: calc.d });
      if (!r.ok) return toast({ kind: "error", title: r.error ?? "Couldn't create the campaign" });
      if (r.active) {
        toast({ kind: "success", title: r.message ?? "You're live" });
        return router.refresh();
      }
      setPending({ id: r.promotionId!, payable: r.payable! });
    });

  if (!prices.length) return <p className="py-8 text-center text-[14px] opacity-70">Highlight placements aren&apos;t on sale right now — check back soon.</p>;
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={lab}>What do you want to promote?
            <select value={targetType} onChange={(e) => { const t = e.target.value as "brand" | "product"; setTargetType(t); setSlot(prices.find((p) => p.target_types.split(",").includes(t))?.slot ?? ""); setPending(null); }} className={`${field} mt-1`}>
              <option value="brand">My whole business (brand + all products)</option>
              {products.length > 0 && <option value="product">One product</option>}
            </select>
          </label>
          {targetType === "product" && (
            <label className={lab}>Product
              <select value={productId} onChange={(e) => { setProductId(Number(e.target.value)); setPending(null); }} className={`${field} mt-1`}>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            </label>
          )}
        </div>
        <fieldset>
          <legend className={lab}>Where should it show?</legend>
          <div className="mt-1 grid gap-2 sm:grid-cols-2">
            {slots.map((p) => (
              <button type="button" key={p.slot} onClick={() => { setSlot(p.slot); setPending(null); }} className={cn("rounded-2xl border p-3 text-left transition", p.slot === price?.slot ? "border-brand bg-brand/5 ring-2 ring-brand/20" : "border-black/10 hover:border-brand/40 dark:border-white/15")}>
                <span className="flex items-center justify-between gap-2 text-[13.5px] font-bold">{p.label}<span className="text-[12px] font-semibold text-brand">{inr(Number(p.price_per_day))}/day</span></span>
                <span className="mt-0.5 block text-[12px] opacity-70">{p.description}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className={lab}>Who sees it
            <select value={scope} onChange={(e) => { setScope(e.target.value as typeof scope); setScopeValue(""); setPending(null); }} className={`${field} mt-1`}>
              <option value="global">Everyone (all India)</option><option value="category">Shoppers in one category</option><option value="state">One state</option><option value="city">One city</option><option value="country">One country</option>
            </select>
          </label>
          {scope !== "global" && (
            <label className={lab}>{scope === "category" ? "Category" : scope}
              {scope === "category" ? <select value={scopeValue} onChange={(e) => setScopeValue(e.target.value)} className={`${field} mt-1`}><option value="">Choose…</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                : <input value={scopeValue} onChange={(e) => setScopeValue(e.target.value)} placeholder={scope === "state" ? "Maharashtra" : scope === "city" ? "Pune" : "India"} className={`${field} mt-1`} />}
            </label>
          )}
          <label className={lab}>For how many days ({price?.min_days}–{price?.max_days})
            <input type="number" inputMode="numeric" min={price?.min_days} max={price?.max_days} value={days} onChange={(e) => { setDays(Number(e.target.value) || 0); setPending(null); }} className={`${field} mt-1`} />
          </label>
        </div>
      </div>

      <motion.aside layout className="h-fit space-y-3 rounded-3xl border border-black/10 p-5 dark:border-white/15">
        <p className="flex items-center gap-2 text-[13px] font-bold"><Rocket className="size-4 text-brand" /> Your campaign</p>
        {calc && price ? (
          <>
            <dl className="space-y-1.5 text-[13.5px]">
              <div className="flex justify-between"><dt className="opacity-70">{price.label}</dt><dd>{inr(calc.perDay)} × {calc.d} days</dd></div>
              {calc.freeDays > 0 && <div className="flex justify-between text-ok"><dt>Free days from your plan</dt><dd>− {calc.freeDays} days</dd></div>}
              <div className="flex justify-between border-t border-black/10 pt-2 text-[15px] font-extrabold dark:border-white/15"><dt>To pay</dt><dd>{calc.payable > 0 ? `${inr(calc.payable)} + GST` : "Free"}</dd></div>
            </dl>
            <p className="flex items-start gap-2 rounded-xl bg-black/5 p-3 text-[12.5px] dark:bg-white/10"><Sparkles className="mt-0.5 size-4 shrink-0 text-brand" />Estimated reach: about <b>{calc.reach.toLocaleString("en-IN")}</b> extra views, based on how often your {targetType === "brand" ? "listings are" : "product is"} viewed today.</p>
            <p className="flex items-center gap-2 text-[12px] opacity-70"><CalendarDays className="size-4" /> Your plan ({free.plan}) includes {free.included} free highlight days a month · {free.left} left.</p>
            {pending ? (
              <PayButton className="w-full" size="lg" label={`Pay ${inr(pending.payable)} + GST & go live`} input={{ purpose: "promotion", refId: String(pending.id), amount: pending.payable, gstPercent: 18, description: `Highlight — ${slotLabel(price.slot)}` }} onDone={() => { setPending(null); router.refresh(); }} />
            ) : (
              <button onClick={go} disabled={busy || (scope !== "global" && !scopeValue.trim()) || (targetType === "product" && !productId)} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand px-6 text-[14px] font-bold text-white transition hover:bg-brand-600 active:scale-[0.98] disabled:opacity-50">
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Megaphone className="size-4" />} {calc.payable > 0 ? "Continue to payment" : "Go live — it's free"}
              </button>
            )}
          </>
        ) : <p className="text-[13px] opacity-70">Pick a placement.</p>}
      </motion.aside>
    </div>
  );
}

const TONE: Record<string, string> = { active: "bg-ok/10 text-ok", pending_payment: "bg-gold/15 text-gold", expired: "bg-black/5 opacity-70 dark:bg-white/10", cancelled: "bg-black/5 opacity-70 dark:bg-white/10" };

export function CampaignList({ rows }: { rows: PromotionRow[] }) {
  const router = useRouter();
  const { toast } = useToast();
  if (!rows.length) return <p className="py-6 text-center text-[13.5px] opacity-70">No campaigns yet — your first one takes a minute.</p>;
  return (
    <ul className="divide-y divide-black/5 dark:divide-white/10">
      {rows.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
          <div className="min-w-0 flex-1 basis-56">
            <p className="truncate text-[14px] font-semibold">{r.target_name ?? r.target_type} · {slotLabel(r.slot)}</p>
            <p className="text-[12px] opacity-70">{r.scope === "global" ? "Everywhere" : `${r.scope}: ${r.scope_value}`} · {r.days} days{r.free_days ? ` (${r.free_days} free)` : ""} · {r.status === "active" && r.ends_at ? `ends ${r.ends_at.slice(0, 10)}` : r.created_at.slice(0, 10)}</p>
          </div>
          {r.status === "active" || r.status === "expired" ? <p className="text-[12.5px]"><b>{r.impressions.toLocaleString("en-IN")}</b> seen · <b>{r.clicks.toLocaleString("en-IN")}</b> clicks</p> : null}
          <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold", TONE[r.status])}>{r.status === "pending_payment" ? "Waiting for payment" : r.status}</span>
          {r.status === "pending_payment" && (
            <>
              <PayButton size="sm" label={`Pay ${inr(r.amount)} + GST`} input={{ purpose: "promotion", refId: String(r.id), amount: r.amount, gstPercent: 18, description: `Highlight — ${slotLabel(r.slot)}` }} onDone={() => router.refresh()} />
              <button aria-label="Cancel campaign" onClick={async () => { const x = await cancelPromotionAction(r.id); toast({ kind: x.ok ? "success" : "error", title: x.ok ? x.message ?? "Cancelled" : x.error ?? "Couldn't cancel" }); router.refresh(); }} className="grid size-9 place-items-center rounded-full ring-1 ring-black/10 hover:text-sale dark:ring-white/15"><Trash2 className="size-4" /></button>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
