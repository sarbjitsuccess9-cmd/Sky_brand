"use client";

import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { filterInput } from "@/features/admin/components/AdminUI";
import {
  adjustLedgerAction, decidePayoutAction, deleteLinkAction, deleteProAction, giftCreditsAction, grantPlanAction, logComplaintAction, markQuotePaidAction, moderateReviewAction, proControlsAction,
  referralToEnquiryAction, reviewKycAction, revealKycNumberAction, saveCategoryMapAction, saveLinkAction, savePackAction, savePlanAction, saveSettingsAction, saveTypeAction, setProStatusAction, updateComplaintAction,
} from "../adminActions";
import { checklistsToText, stagesToText, type Stage } from "../types";

const area = "w-full rounded-xl border border-line bg-white px-3 py-2 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
const lbl = "mb-1 block text-[12px] font-semibold text-muted";

export function StatusForm({ id, status }: { id: number; status: string }) {
  return (
    <ActionForm action={setProStatusAction} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <input name="reason" placeholder="Reason (shown to them when rejecting or pausing)" className={`${filterInput} w-full`} />
      <label className="flex items-center gap-2 text-[12px] text-muted"><input type="checkbox" name="force" value="1" className="accent-brand" /> verify without an approved paper</label>
      <div className="flex flex-wrap gap-1.5">
        {status !== "verified" && <SubmitButton name="status" value="verified" variant="ok" size="sm">Verify</SubmitButton>}
        {status === "pending" && <SubmitButton name="status" value="rejected" variant="danger" size="sm">Reject</SubmitButton>}
        {status === "verified" && <SubmitButton name="status" value="suspended" variant="danger" size="sm">Pause</SubmitButton>}
        {["suspended", "rejected"].includes(status) && <SubmitButton name="status" value="pending" variant="outline" size="sm">Back to review</SubmitButton>}
      </div>
    </ActionForm>
  );
}

export function KycReview({ id }: { id: number }) {
  return (
    <ActionForm action={reviewKycAction} className="flex flex-wrap items-center gap-1.5">
      <input type="hidden" name="id" value={id} />
      <input name="note" placeholder="Note (needed to reject)" className={`${filterInput} w-44`} />
      <SubmitButton name="decision" value="approve" variant="ok" size="xs">Approve</SubmitButton>
      <SubmitButton name="decision" value="reject" variant="danger" size="xs">Send back</SubmitButton>
    </ActionForm>
  );
}
export function RevealNumber({ id }: { id: number }) {
  return <ActionForm action={revealKycNumberAction}><input type="hidden" name="id" value={id} /><SubmitButton size="xs" variant="ghost">Show number (logged)</SubmitButton></ActionForm>;
}

export function ProControls({ pro, plans }: { pro: { id: number; featured: number; commission_pct: number | null; max_open: number }; plans: { plan_key: string; label: string }[] }) {
  return (
    <div className="space-y-4">
      <ActionForm action={proControlsAction} className="space-y-2">
        <input type="hidden" name="id" value={pro.id} />
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="featured" defaultChecked={pro.featured === 1} className="accent-brand" /> Feature on the directory</label>
        <div className="grid grid-cols-2 gap-2">
          <div><label className={lbl}>Sky&apos;s cut % (blank = default)</label><input name="commission_pct" type="number" step="0.5" min={0} max={60} defaultValue={pro.commission_pct ?? ""} className={`${filterInput} w-full`} /></div>
          <div><label className={lbl}>Most open cases</label><input name="max_open" type="number" min={1} defaultValue={pro.max_open} className={`${filterInput} w-full`} /></div>
        </div>
        <SubmitButton size="sm">Save</SubmitButton>
      </ActionForm>
      <ActionForm action={grantPlanAction} className="flex flex-wrap items-end gap-2 border-t border-line pt-3">
        <input type="hidden" name="id" value={pro.id} />
        <div><label className={lbl}>Give a plan (no charge)</label><select name="plan_key" className={filterInput}>{plans.map((p) => <option key={p.plan_key} value={p.plan_key}>{p.label}</option>)}</select></div>
        <div><label className={lbl}>Days</label><input name="days" type="number" min={1} max={365} defaultValue={30} className={`${filterInput} w-20`} /></div>
        <SubmitButton size="sm" variant="outline">Give plan</SubmitButton>
      </ActionForm>
      <ActionForm action={giftCreditsAction} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="id" value={pro.id} />
        <div><label className={lbl}>Credits (negative takes back)</label><input name="credits" type="number" className={`${filterInput} w-28`} /></div>
        <div className="min-w-0 flex-1"><label className={lbl}>Why</label><input name="note" className={`${filterInput} w-full`} /></div>
        <SubmitButton size="sm" variant="outline">Add credits</SubmitButton>
      </ActionForm>
      <ActionForm action={adjustLedgerAction} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="id" value={pro.id} />
        <div><label className={lbl}>Wallet adjustment ₹</label><input name="amount" type="number" step="0.01" className={`${filterInput} w-28`} /></div>
        <div className="min-w-0 flex-1"><label className={lbl}>Reason (they see it)</label><input name="note" className={`${filterInput} w-full`} /></div>
        <SubmitButton size="sm" variant="outline">Book it</SubmitButton>
      </ActionForm>
    </div>
  );
}
export function DeletePro({ id }: { id: number }) {
  return <ActionForm action={deleteProAction}><input type="hidden" name="id" value={id} /><ConfirmButton confirmLabel="Yes, remove this professional">Remove professional</ConfirmButton></ActionForm>;
}
export function ReviewToggle({ id, hidden }: { id: number; hidden: boolean }) {
  return <ActionForm action={moderateReviewAction}><input type="hidden" name="id" value={id} /><SubmitButton size="xs" variant="ghost">{hidden ? "Show" : "Hide"}</SubmitButton></ActionForm>;
}
export function LogComplaint({ id }: { id: number }) {
  return (
    <ActionForm action={logComplaintAction} resetOnSuccess className="flex gap-2">
      <input type="hidden" name="id" value={id} />
      <input name="body" placeholder="Log a complaint someone raised by phone" className={`${filterInput} flex-1`} />
      <SubmitButton size="sm" variant="outline">Log</SubmitButton>
    </ActionForm>
  );
}

export function TypeForm({ t, types }: { t?: { type_key: string; label: string; plural: string; tagline: string; description: string | null; registration_label: string; requires_licence: number; stages: string | null; checklists: string | null; sort_order: number; is_active: number }; types?: never }) {
  const stages = t?.stages ? (JSON.parse(t.stages) as Stage[]) : null;
  const lists = t?.checklists ? (JSON.parse(t.checklists) as Record<string, string[]>) : null;
  void types;
  return (
    <ActionForm action={saveTypeAction} resetOnSuccess={!t} className="grid gap-3 sm:grid-cols-2">
      {t && <input type="hidden" name="type_key" value={t.type_key} />}
      <div><label className={lbl}>Name</label><input name="label" required defaultValue={t?.label} className={`${filterInput} w-full`} placeholder="Company Secretary" /></div>
      <div><label className={lbl}>Plural</label><input name="plural" defaultValue={t?.plural} className={`${filterInput} w-full`} /></div>
      <div className="sm:col-span-2"><label className={lbl}>One-line promise</label><input name="tagline" defaultValue={t?.tagline} className={`${filterInput} w-full`} /></div>
      <div className="sm:col-span-2"><label className={lbl}>Description</label><input name="description" defaultValue={t?.description ?? ""} className={`${filterInput} w-full`} /></div>
      <div><label className={lbl}>What we ask for at sign-up</label><input name="registration_label" defaultValue={t?.registration_label ?? "Registration / licence number"} className={`${filterInput} w-full`} /></div>
      <div className="flex items-end gap-4 pb-1 text-[13px]"><label className="flex items-center gap-2"><input type="checkbox" name="requires_licence" defaultChecked={t ? t.requires_licence === 1 : true} className="accent-brand" /> Licence required</label><label className="flex items-center gap-2"><input type="checkbox" name="is_active" defaultChecked={t ? t.is_active === 1 : true} className="accent-brand" /> Active</label><input name="sort_order" type="number" defaultValue={t?.sort_order ?? 50} className={`${filterInput} w-20`} aria-label="Order" /></div>
      <div><label className={lbl}>Case stages (one per line)</label><textarea name="stages" rows={5} defaultValue={stagesToText(stages)} className={area} placeholder={"intake|Intake\nworking|In progress\ndone|Done"} /></div>
      <div><label className={lbl}>Case checklist — a line per task; “gst: task” for one kind of enquiry</label><textarea name="checklists" rows={5} defaultValue={checklistsToText(lists)} className={area} /></div>
      <div className="sm:col-span-2"><SubmitButton size="sm">{t ? "Save type" : "Add this type"}</SubmitButton></div>
    </ActionForm>
  );
}

export function CategoryMap({ cats, types }: { cats: { cat_key: string; label: string; partner_types: string }[]; types: { type_key: string; label: string }[] }) {
  return (
    <ActionForm action={saveCategoryMapAction}>
      <div className="overflow-x-auto rounded-2xl border border-line bg-white">
        <table className="w-full min-w-[640px] text-[13px]">
          <thead className="border-b border-line bg-mist/60"><tr><th className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-faint">Kind of enquiry</th>{types.map((t) => <th key={t.type_key} className="px-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-faint">{t.label}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">{cats.map((c) => { const on = new Set(c.partner_types.split(",").filter(Boolean)); return (
            <tr key={c.cat_key}><td className="px-3 py-2 font-semibold">{c.label}<span className="ml-2 font-normal text-faint">{c.cat_key}</span></td>
              {types.map((t) => <td key={t.type_key} className="px-2 py-2 text-center"><input type="checkbox" name={`cat_${c.cat_key}`} value={t.type_key} defaultChecked={on.has(t.type_key)} className="accent-brand" aria-label={`${c.label} for ${t.label}`} /></td>)}</tr>); })}</tbody>
        </table>
      </div>
      <p className="mt-2 text-[12px] text-faint">Leave a row empty and every professional type may take it.</p>
      <SubmitButton size="sm" className="mt-3">Save who sees what</SubmitButton>
    </ActionForm>
  );
}

export function PlanForm({ p, types }: { p?: { plan_key: string; label: string; tagline: string; price: number; duration_days: number; gst_percent: number; monthly_picks: number; priority: number; max_open: number; perks: string | null; type_keys: string; is_active: number; sort_order: number }; types: { type_key: string; label: string }[] }) {
  const on = new Set((p?.type_keys ?? "").split(",").filter(Boolean));
  return (
    <ActionForm action={savePlanAction} resetOnSuccess={!p} className="grid gap-3 sm:grid-cols-4">
      {p && <input type="hidden" name="plan_key" value={p.plan_key} />}
      <div className="sm:col-span-2"><label className={lbl}>Plan name</label><input name="label" required defaultValue={p?.label} className={`${filterInput} w-full`} /></div>
      <div className="sm:col-span-2"><label className={lbl}>Tagline</label><input name="tagline" defaultValue={p?.tagline} className={`${filterInput} w-full`} /></div>
      <div><label className={lbl}>Price ₹ / term</label><input name="price" type="number" min={0} step="1" defaultValue={p?.price ?? 0} className={`${filterInput} w-full`} /></div>
      <div><label className={lbl}>Term (days)</label><input name="duration_days" type="number" min={1} defaultValue={p?.duration_days ?? 30} className={`${filterInput} w-full`} /></div>
      <div><label className={lbl}>GST %</label><input name="gst_percent" type="number" min={0} max={28} defaultValue={p?.gst_percent ?? 18} className={`${filterInput} w-full`} /></div>
      <div><label className={lbl}>Leads a month</label><input name="monthly_picks" type="number" min={0} defaultValue={p?.monthly_picks ?? 3} className={`${filterInput} w-full`} /></div>
      <div><label className={lbl}>Priority (higher = offered first)</label><input name="priority" type="number" min={0} defaultValue={p?.priority ?? 0} className={`${filterInput} w-full`} /></div>
      <div><label className={lbl}>Open cases allowed</label><input name="max_open" type="number" min={1} defaultValue={p?.max_open ?? 10} className={`${filterInput} w-full`} /></div>
      <div><label className={lbl}>Order</label><input name="sort_order" type="number" defaultValue={p?.sort_order ?? 10} className={`${filterInput} w-full`} /></div>
      <label className="flex items-end gap-2 pb-2 text-[13px]"><input type="checkbox" name="is_active" defaultChecked={p ? p.is_active === 1 : true} className="accent-brand" /> On sale</label>
      <div className="sm:col-span-4"><label className={lbl}>Perks (one per line)</label><textarea name="perks" rows={3} defaultValue={p?.perks ?? ""} className={area} /></div>
      <fieldset className="sm:col-span-4"><legend className={lbl}>Only for these types (none ticked = everyone)</legend><div className="flex flex-wrap gap-2">{types.map((t) => <label key={t.type_key} className="flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[12.5px]"><input type="checkbox" name="type_keys" value={t.type_key} defaultChecked={on.has(t.type_key)} className="accent-brand" />{t.label}</label>)}</div></fieldset>
      <div className="sm:col-span-4"><SubmitButton size="sm">{p ? "Save plan" : "Add plan"}</SubmitButton></div>
    </ActionForm>
  );
}
export function PackForm({ k }: { k?: { pack_key: string; label: string; credits: number; price: number; gst_percent: number; is_active: number; sort_order: number } }) {
  return (
    <ActionForm action={savePackAction} resetOnSuccess={!k} className="flex flex-wrap items-end gap-2">
      {k && <input type="hidden" name="pack_key" value={k.pack_key} />}
      <div><label className={lbl}>Name</label><input name="label" required defaultValue={k?.label} className={`${filterInput} w-40`} /></div>
      <div><label className={lbl}>Credits</label><input name="credits" type="number" min={1} defaultValue={k?.credits} className={`${filterInput} w-20`} /></div>
      <div><label className={lbl}>Price ₹</label><input name="price" type="number" min={1} defaultValue={k?.price} className={`${filterInput} w-24`} /></div>
      <div><label className={lbl}>GST %</label><input name="gst_percent" type="number" min={0} max={28} defaultValue={k?.gst_percent ?? 18} className={`${filterInput} w-16`} /></div>
      <div><label className={lbl}>Order</label><input name="sort_order" type="number" defaultValue={k?.sort_order ?? 10} className={`${filterInput} w-16`} /></div>
      <label className="flex items-center gap-1.5 pb-2 text-[13px]"><input type="checkbox" name="is_active" defaultChecked={k ? k.is_active === 1 : true} className="accent-brand" /> On sale</label>
      <SubmitButton size="sm" variant={k ? "outline" : "primary"}>{k ? "Save" : "Add pack"}</SubmitButton>
    </ActionForm>
  );
}

export function SettingsForm({ values }: { values: Record<string, string> }) {
  return (
    <ActionForm action={saveSettingsAction} className="grid gap-3 sm:grid-cols-2">
      <div><label className={lbl}>Sky&apos;s cut of each fee (%)</label><input name="commission_pct" type="number" step="0.5" defaultValue={values.commission_pct ?? "10"} className={`${filterInput} w-full`} /></div>
      <div><label className={lbl}>Smallest payout (₹)</label><input name="min_payout" type="number" defaultValue={values.min_payout ?? "500"} className={`${filterInput} w-full`} /></div>
      <div><label className={lbl}>Days an earning waits before payout</label><input name="payout_hold_days" type="number" defaultValue={values.payout_hold_days ?? "0"} className={`${filterInput} w-full`} /></div>
      <div><label className={lbl}>Days a client can review after a case</label><input name="review_window_days" type="number" defaultValue={values.review_window_days ?? "60"} className={`${filterInput} w-full`} /></div>
      <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="auto_verify" defaultChecked={values.auto_verify === "1"} className="accent-brand" /> Verify new professionals automatically (not recommended)</label>
      <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="referral_enquiry" defaultChecked={values.referral_enquiry === "1"} className="accent-brand" /> Let “works with” suggestions open enquiries without a staff check</label>
      <div className="sm:col-span-2"><SubmitButton size="sm">Save rules</SubmitButton></div>
    </ActionForm>
  );
}

export function LinkForm({ types }: { types: { type_key: string; label: string }[] }) {
  return (
    <ActionForm action={saveLinkAction} resetOnSuccess className="flex flex-wrap items-end gap-2">
      <div><label className={lbl}>From</label><select name="from_type" className={filterInput}>{types.map((t) => <option key={t.type_key} value={t.type_key}>{t.label}</option>)}</select></div>
      <div><label className={lbl}>works with</label><select name="to_type" className={filterInput} defaultValue={types[1]?.type_key}>{types.map((t) => <option key={t.type_key} value={t.type_key}>{t.label}</option>)}</select></div>
      <div className="min-w-40 flex-1"><label className={lbl}>When to suggest it</label><input name="note" className={`${filterInput} w-full`} /></div>
      <div><label className={lbl}>Weight 1–10</label><input name="weight" type="number" min={1} max={10} defaultValue={5} className={`${filterInput} w-20`} /></div>
      <label className="flex items-center gap-1.5 pb-2 text-[13px]"><input type="checkbox" name="both" className="accent-brand" /> both ways</label>
      <SubmitButton size="sm">Link</SubmitButton>
    </ActionForm>
  );
}
export function DeleteLink({ id }: { id: number }) {
  return <ActionForm action={deleteLinkAction}><input type="hidden" name="id" value={id} /><ConfirmButton>Remove</ConfirmButton></ActionForm>;
}
export function ReferralButtons({ id }: { id: number }) {
  return (
    <ActionForm action={referralToEnquiryAction} className="flex gap-1.5">
      <input type="hidden" name="id" value={id} />
      <SubmitButton name="decision" value="open" size="xs" variant="ok">Open an enquiry</SubmitButton>
      <SubmitButton name="decision" value="dismiss" size="xs" variant="ghost">Dismiss</SubmitButton>
    </ActionForm>
  );
}

export function MarkQuotePaid({ id }: { id: number }) {
  return <ActionForm action={markQuotePaidAction}><input type="hidden" name="id" value={id} /><SubmitButton size="xs" variant="ok">Client paid — book it</SubmitButton></ActionForm>;
}
export function PayoutButtons({ id, status }: { id: number; status: string }) {
  if (["paid", "rejected"].includes(status)) return null;
  return (
    <ActionForm action={decidePayoutAction} className="flex flex-wrap items-center gap-1.5">
      <input type="hidden" name="id" value={id} />
      <input name="reference" placeholder="UTR / reference" className={`${filterInput} w-36`} />
      <input name="note" placeholder="Note (to decline)" className={`${filterInput} w-36`} />
      {status === "requested" && <SubmitButton name="decision" value="approve" size="xs" variant="outline">Approve</SubmitButton>}
      <SubmitButton name="decision" value="paid" size="xs" variant="ok">Mark paid</SubmitButton>
      <SubmitButton name="decision" value="reject" size="xs" variant="danger">Decline</SubmitButton>
    </ActionForm>
  );
}
export function ComplaintForm({ c }: { c: { id: number; status: string; resolution: string | null } }) {
  return (
    <ActionForm action={updateComplaintAction} className="flex flex-wrap items-center gap-1.5">
      <input type="hidden" name="id" value={c.id} />
      <select name="status" defaultValue={c.status} className={filterInput}>{["open", "investigating", "resolved", "dismissed"].map((s) => <option key={s} value={s}>{s}</option>)}</select>
      <input name="resolution" defaultValue={c.resolution ?? ""} placeholder="Outcome" className={`${filterInput} w-52`} />
      <SubmitButton size="xs" variant="outline">Save</SubmitButton>
    </ActionForm>
  );
}
