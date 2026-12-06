"use client";

import { useState } from "react";
import { Eye, EyeOff, Plus, Sparkles, Trash2, Zap } from "lucide-react";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { moderateReviewAction } from "@/features/reviews/actions";
import { deleteHighlightAction, highlightBrandEverywhereAction, recalcStatsAction, saveHighlightAction, savePromoPriceAction, saveRankPolicyAction, setSkyBoostAction, toggleHighlightAction } from "../actions";
import { LABELS, SCOPES, SLOTS, type RankSettings } from "../types";
import type { Option, PriceRow, TargetOptions } from "../queries";

const input = "h-9 w-full rounded-xl border border-line bg-white px-3 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
const lab = "block text-[11px] font-medium uppercase tracking-wider text-faint";
const Sel = ({ options, ...p }: { options: Option[] } & React.SelectHTMLAttributes<HTMLSelectElement>) => (
  <select {...p} className={`${input} mt-1`}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
);

/** Add a highlight: pick brand / product / course / service / webinar / category, where it applies, how strong, for how long. */
export function HighlightForm({ options }: { options: TargetOptions }) {
  const [type, setType] = useState<keyof TargetOptions | "page">("brand");
  const [scope, setScope] = useState("global");
  return (
    <ActionForm action={saveHighlightAction} resetOnSuccess className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className={lab}>What<select name="target_type" value={type} onChange={(e) => setType(e.target.value as typeof type)} className={`${input} mt-1`}>
        {["brand", "product", "course", "service", "webinar", "category"].map((t) => <option key={t} value={t}>{t === "service" ? "service (expert)" : t}</option>)}
      </select></label>
      <label className={`${lab} sm:col-span-1 lg:col-span-2`}>Which one{type !== "page" && <Sel key={type} name="target" options={options[type]} />}</label>
      <label className={lab}>Label<Sel name="label" options={LABELS.map((l) => ({ value: l, label: l }))} defaultValue="Featured" /></label>
      <label className={lab}>Where it applies<select name="scope" value={scope} onChange={(e) => setScope(e.target.value)} className={`${input} mt-1`}>
        {SCOPES.map((s) => <option key={s} value={s}>{s === "page-slot" ? "one page slot" : s}</option>)}
      </select></label>
      <label className={lab}>{scope === "category" ? "Category" : scope === "page-slot" ? "Slot" : scope === "global" ? "—" : `${scope} name`}
        {scope === "category" ? <Sel name="scope_value" options={options.category} /> : scope === "page-slot" ? <Sel name="scope_value" options={SLOTS} /> : <input name="scope_value" disabled={scope === "global"} placeholder={scope === "state" ? "Maharashtra" : scope === "city" ? "Pune" : scope === "country" ? "India" : ""} className={`${input} mt-1`} />}
      </label>
      <label className={lab}>Slot<Sel name="slot" options={[{ value: "", label: "Every slot" }, ...SLOTS]} /></label>
      <label className={lab}>Strength (1–100)<input name="weight" type="number" min={1} max={100} defaultValue={60} className={`${input} mt-1`} /></label>
      <label className={lab}>Starts<input name="starts_at" type="datetime-local" className={`${input} mt-1`} /></label>
      <label className={lab}>Ends<input name="ends_at" type="datetime-local" className={`${input} mt-1`} /></label>
      <label className={`${lab} sm:col-span-2`}>Note<input name="note" maxLength={255} placeholder="Why — campaign, partner deal…" className={`${input} mt-1`} /></label>
      <div className="flex items-end"><SubmitButton><Plus className="size-4" /> Add highlight</SubmitButton></div>
    </ActionForm>
  );
}

export function HighlightActions({ id, active, editable }: { id: number; active: boolean; editable: boolean }) {
  return (
    <div className="flex items-center gap-1.5">
      <ActionForm action={toggleHighlightAction}><input type="hidden" name="id" value={id} />
        <SubmitButton size="xs" variant="outline" title={active ? "Pause" : "Resume"}>{active ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}{active ? "Pause" : "Resume"}</SubmitButton></ActionForm>
      {editable && (
        <ActionForm action={deleteHighlightAction}><input type="hidden" name="id" value={id} /><ConfirmButton><Trash2 className="size-3.5" /></ConfirmButton></ActionForm>
      )}
    </div>
  );
}

export function QuickBrandSwitch({ brands }: { brands: Option[] }) {
  return (
    <ActionForm action={highlightBrandEverywhereAction} className="flex flex-wrap items-end gap-2">
      <label className={`${lab} min-w-[220px] flex-1`}>Highlight this brand everywhere<Sel name="brand" options={brands} /></label>
      <label className={`${lab} w-24`}>Days (0 = open)<input name="days" type="number" min={0} max={365} defaultValue={30} className={`${input} mt-1`} /></label>
      <SubmitButton><Zap className="size-4" /> Highlight</SubmitButton>
    </ActionForm>
  );
}

export function SkyBoostSwitch({ on }: { on: boolean }) {
  return (
    <ActionForm action={setSkyBoostAction} className="flex items-center gap-3">
      <input type="hidden" name="on" value={on ? "0" : "1"} />
      <Sparkles className="size-5 text-brand" />
      <div className="min-w-0 flex-1"><p className="text-[13px] font-semibold">Sky Brand own products, services &amp; courses always boosted</p><p className="text-[12px] text-muted">{on ? "On — they take the first places in every area (labelled “Sky Brand”)." : "Off — they rank like everyone else."}</p></div>
      <SubmitButton variant={on ? "ok" : "outline"}>{on ? "On · turn off" : "Off · turn on"}</SubmitButton>
    </ActionForm>
  );
}

export function RecalcButton() {
  return <ActionForm action={async () => recalcStatsAction()}><SubmitButton variant="outline" size="sm">Recalculate sales &amp; ratings now</SubmitButton></ActionForm>;
}

const N = ({ name, label, v, step }: { name: string; label: string; v: number; step?: string }) => (
  <label className={lab}>{label}<input name={name} type="number" step={step ?? "any"} defaultValue={v} className={`${input} mt-1`} /></label>
);
const PLANS = ["spark", "ignite", "ascend", "summit", "titan", "empire"] as const;

export function PolicyForm({ s }: { s: RankSettings }) {
  const TIER_NAMES = { promoted: "① Featured & sponsored", viewed: "② Most viewed & used", sellers: "③ Top sellers", new: "④ New sellers" } as const;
  const [order, setOrder] = useState<string[]>(s.tierOrder);
  const move = (i: number, d: number) => setOrder((o) => { const n = [...o]; const j = i + d; if (j < 0 || j >= n.length) return o; [n[i], n[j]] = [n[j]!, n[i]!]; return n; });
  return (
    <ActionForm action={saveRankPolicyAction} className="space-y-6">
      <fieldset className="space-y-2"><legend className="mb-1 font-display text-[15px] font-bold">Section order &amp; size</legend>
        <input type="hidden" name="tier_order" value={order.join(",")} />
        {order.map((t, i) => (
          <div key={t} className="flex items-center gap-2 rounded-xl border border-line bg-white p-2">
            <span className="flex-1 text-[13px] font-semibold">{TIER_NAMES[t as keyof typeof TIER_NAMES]}</span>
            <label className="flex items-center gap-1 text-[12px] text-muted">show<input name={`c_${t}`} type="number" min={0} max={24} defaultValue={s.tierCounts[t as keyof typeof s.tierCounts]} className={`${input} !w-16`} /></label>
            <button type="button" onClick={() => move(i, -1)} className="rounded-full px-2 py-1 text-[12px] ring-1 ring-line hover:bg-mist" aria-label="Move up">↑</button>
            <button type="button" onClick={() => move(i, 1)} className="rounded-full px-2 py-1 text-[12px] ring-1 ring-line hover:bg-mist" aria-label="Move down">↓</button>
          </div>
        ))}
      </fieldset>
      <fieldset><legend className="mb-2 font-display text-[15px] font-bold">Score weights</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <N name="w_highlight" label="Highlight (× strength)" v={s.weights.highlight} /><N name="w_views" label="Views" v={s.weights.views} /><N name="w_sales" label="Sales" v={s.weights.sales} /><N name="w_uses" label="Uses / enrolments" v={s.weights.uses} />
          <N name="w_rating" label="Rating (Bayesian)" v={s.weights.rating} /><N name="w_fresh" label="Freshness" v={s.weights.fresh} /><N name="w_rotate" label="Hourly rotation" v={s.weights.rotate} /><N name="sky_boost" label="Sky Brand own boost" v={s.skyBoost} />
        </div></fieldset>
      <fieldset><legend className="mb-2 font-display text-[15px] font-bold">Plan points (big → small) &amp; free highlight days a month</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">{[...PLANS].reverse().map((p) => <N key={p} name={`p_${p}`} label={`${p} points`} v={s.planPoints[p]} />)}</div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-6">{[...PLANS].reverse().map((p) => <N key={p} name={`f_${p}`} label={`${p} free days`} v={s.planFreeDays[p]} />)}</div>
      </fieldset>
      <fieldset><legend className="mb-2 font-display text-[15px] font-bold">Page rules</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <N name="promoted_per_page" label="Max promoted per page" v={s.promotedPerPage} /><N name="sky_max_promoted" label="Max Sky Brand in promoted" v={s.skyMaxPromoted} /><N name="max_per_brand" label="Max per brand in a section" v={s.maxPerBrand} /><N name="new_days" label="“New” for (days)" v={s.newDays} />
          <label className={lab}>Plans from here get a free Featured place<select name="plan_feature_min" defaultValue={s.planFeatureMin} className={`${input} mt-1`}><option value="">Off</option>{PLANS.map((p) => <option key={p} value={p}>{p} and above</option>)}</select></label>
          <N name="bayes_prior_mean" label="Starting rating" v={s.bayesMean} /><N name="bayes_prior_weight" label="Prior = this many reviews" v={s.bayesWeight} />
        </div></fieldset>
      <fieldset><legend className="mb-2 font-display text-[15px] font-bold">Ad price multipliers by location</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">{(["global", "country", "category", "state", "city"] as const).map((k) => <N key={k} name={`mult_${k}`} label={k} v={s.scopeMultipliers[k] ?? 1} />)}</div></fieldset>
      <fieldset><legend className="mb-2 font-display text-[15px] font-bold">Review rules</legend>
        <div className="grid gap-3 sm:grid-cols-4">
          <N name="review_daily_limit" label="Reviews per account per day" v={s.reviewDailyLimit} />
          <label className="flex items-center gap-2 pt-5 text-[13px]"><input type="checkbox" name="review_auto_publish" defaultChecked={s.reviewAutoPublish} className="size-4 accent-brand" /> Publish straight away (unless filtered)</label>
          <label className={`${lab} sm:col-span-4`}>Words that send a review to moderation (comma separated)<textarea name="profanity_words" rows={2} defaultValue={s.profanity.join(", ")} className="mt-1 w-full rounded-xl border border-line bg-white p-3 text-[13px] outline-none focus:border-brand" /></label>
        </div></fieldset>
      <SubmitButton>Save ranking policy</SubmitButton>
    </ActionForm>
  );
}

export function PriceForm({ p }: { p: PriceRow }) {
  return (
    <ActionForm action={savePromoPriceAction} className="grid items-end gap-2 rounded-xl border border-line bg-white p-3 sm:grid-cols-[1.4fr_90px_70px_70px_70px_1fr_auto_auto]">
      <input type="hidden" name="slot" value={p.slot} />
      <label className={lab}>{p.slot}<input name="label" defaultValue={p.label} className={`${input} mt-1`} /></label>
      <label className={lab}>₹ / day<input name="price_per_day" type="number" min={0} defaultValue={p.price_per_day} className={`${input} mt-1`} /></label>
      <label className={lab}>Min days<input name="min_days" type="number" defaultValue={p.min_days} className={`${input} mt-1`} /></label>
      <label className={lab}>Max days<input name="max_days" type="number" defaultValue={p.max_days} className={`${input} mt-1`} /></label>
      <label className={lab}>Strength<input name="weight" type="number" defaultValue={p.weight} className={`${input} mt-1`} /></label>
      <label className={lab}>For<input name="target_types" defaultValue={p.target_types} className={`${input} mt-1`} /></label>
      <input type="hidden" name="description" value={p.description ?? ""} />
      <label className="flex items-center gap-1.5 pb-2 text-[12px]"><input type="checkbox" name="is_active" defaultChecked={!!p.is_active} className="size-4 accent-brand" /> On</label>
      <SubmitButton size="sm">Save</SubmitButton>
    </ActionForm>
  );
}

export function ModerateButtons({ id, status }: { id: number; status: string }) {
  const btn = (to: string, label: string, variant: "ok" | "danger" | "outline") => (
    <ActionForm action={moderateReviewAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="to" value={to} />
      {to === "delete" ? <ConfirmButton>{label}</ConfirmButton> : <SubmitButton size="xs" variant={variant}>{label}</SubmitButton>}</ActionForm>
  );
  return <div className="flex flex-wrap gap-1.5">{status !== "published" && btn("published", "Publish", "ok")}{status !== "hidden" && btn("hidden", "Hide", "outline")}{btn("dismiss", "Dismiss reports", "outline")}{btn("delete", "Delete", "danger")}</div>;
}
