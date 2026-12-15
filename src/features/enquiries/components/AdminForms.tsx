"use client";

import { useRouter } from "next/navigation";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { cn } from "@/lib/utils";
import { assignEnquiryAction, closeEnquiryAction, grantCreditsAction, offerEnquiryAction, releaseEnquiryAction, reopenEnquiryAction, saveCategoryAction, savePartnerAction, savePlanQuotaAction, saveSettingAction, withdrawOfferAction } from "../actions";
import type { Category, PartnerAdmin } from "../queries";

const input = "h-9 w-full rounded-xl border border-line bg-white px-3 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
const label = "block text-[11px] font-medium uppercase tracking-wider text-faint";
type Opt = { value: string; label: string };

export function OfferForm({ id, partners }: { id: number; partners: Opt[] }) {
  const router = useRouter();
  return (
    <ActionForm action={offerEnquiryAction} onSuccess={() => router.refresh()} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={id} />
      <label className={label}>Offer to<select name="partner" className={cn(input, "mt-1 w-56")} defaultValue="auto"><option value="auto">Next best eligible partners</option>{partners.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</select></label>
      <SubmitButton size="sm" variant="dark" className="h-9">Offer</SubmitButton>
    </ActionForm>
  );
}
export function AssignForm({ id, partners }: { id: number; partners: Opt[] }) {
  const router = useRouter();
  return (
    <ActionForm action={assignEnquiryAction} onSuccess={() => router.refresh()} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={id} />
      <label className={label}>Assign straight to<select name="partner" className={cn(input, "mt-1 w-56")} required defaultValue=""><option value="" disabled>Choose a partner…</option>{partners.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</select></label>
      <SubmitButton size="sm" variant="outline" className="h-9">Assign (free)</SubmitButton>
    </ActionForm>
  );
}
export function PartnerAction({ id, partner, kind }: { id: number; partner: string; kind: "withdraw" | "release" }) {
  const router = useRouter();
  return (
    <ActionForm action={kind === "withdraw" ? withdrawOfferAction : releaseEnquiryAction} onSuccess={() => router.refresh()} className="inline">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="partner" value={partner} />
      <ConfirmButton confirmLabel={kind === "withdraw" ? "Withdraw?" : "Take it back?"}>{kind === "withdraw" ? "Withdraw" : "Take back"}</ConfirmButton>
    </ActionForm>
  );
}
export function CloseForm({ id, status }: { id: number; status: string }) {
  const router = useRouter();
  const open = status === "open" || status === "assigned";
  return (
    <div className="flex flex-wrap items-end gap-2">
      {open ? (
        <ActionForm action={closeEnquiryAction} onSuccess={() => router.refresh()} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={id} />
          <label className={label}>Reason<input name="reason" maxLength={200} placeholder="Solved elsewhere, duplicate…" className={cn(input, "mt-1 w-52")} /></label>
          <label className={label}>As<select name="status" className={cn(input, "mt-1 w-28")}><option value="closed">Closed</option><option value="cancelled">Cancelled</option></select></label>
          <SubmitButton size="sm" variant="outline" className="h-9">Close</SubmitButton>
        </ActionForm>
      ) : (
        <ActionForm action={reopenEnquiryAction} onSuccess={() => router.refresh()}><input type="hidden" name="id" value={id} /><SubmitButton size="sm" variant="outline" className="h-9">Reopen &amp; offer again</SubmitButton></ActionForm>
      )}
    </div>
  );
}

export function CategoryForm({ c }: { c?: Category }) {
  const router = useRouter();
  return (
    <ActionForm action={saveCategoryAction} resetOnSuccess={!c} onSuccess={() => router.refresh()} className="flex flex-wrap items-end gap-2">
      <label className={label}>Key<input name="cat_key" required readOnly={!!c} defaultValue={c?.cat_key} pattern="[a-z0-9_]+" placeholder="company_setup" className={cn(input, "mt-1 w-32", c && "bg-mist")} /></label>
      <label className={label}>Name<input name="label" required defaultValue={c?.label} className={cn(input, "mt-1 w-48")} /></label>
      <label className={label}>Partner types<input name="partner_types" defaultValue={c?.partner_types} placeholder="ca, lawyer (empty = any)" className={cn(input, "mt-1 w-48")} /></label>
      <label className={label}>Credits<input name="pick_credits" type="number" min={1} defaultValue={c?.pick_credits ?? 1} className={cn(input, "mt-1 w-16")} /></label>
      <label className={label}>Order<input name="sort_order" type="number" defaultValue={c?.sort_order ?? 50} className={cn(input, "mt-1 w-16")} /></label>
      <label className={label}>On<select name="is_active" defaultValue={c?.is_active ?? 1} className={cn(input, "mt-1 w-16")}><option value="1">Yes</option><option value="0">No</option></select></label>
      <SubmitButton size="sm" variant={c ? "outline" : "dark"} className="h-9">{c ? "Save" : "Add"}</SubmitButton>
    </ActionForm>
  );
}
export function PlanQuotaForm({ p }: { p?: { plan_key: string; label: string; monthly_picks: number; priority: number } }) {
  const router = useRouter();
  return (
    <ActionForm action={savePlanQuotaAction} resetOnSuccess={!p} onSuccess={() => router.refresh()} className="flex flex-wrap items-end gap-2">
      <label className={label}>Plan key<input name="plan_key" required readOnly={!!p} defaultValue={p?.plan_key} className={cn(input, "mt-1 w-28", p && "bg-mist")} /></label>
      <label className={label}>Name<input name="label" required defaultValue={p?.label} className={cn(input, "mt-1 w-32")} /></label>
      <label className={label}>Picks / month<input name="monthly_picks" type="number" min={0} defaultValue={p?.monthly_picks ?? 3} className={cn(input, "mt-1 w-24")} /></label>
      <label className={label}>Priority<input name="priority" type="number" min={0} max={100} defaultValue={p?.priority ?? 0} className={cn(input, "mt-1 w-20")} /></label>
      <SubmitButton size="sm" variant={p ? "outline" : "dark"} className="h-9">{p ? "Save" : "Add plan"}</SubmitButton>
    </ActionForm>
  );
}
export function SettingForm({ s }: { s: { setting_key: string; setting_value: string; description: string | null } }) {
  const router = useRouter();
  return (
    <ActionForm action={saveSettingAction} onSuccess={() => router.refresh()} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="setting_key" value={s.setting_key} />
      <label className={cn(label, "min-w-56 flex-1")}>{s.description ?? s.setting_key}<input name="setting_value" inputMode="numeric" defaultValue={s.setting_value} className={cn(input, "mt-1 w-28")} /></label>
      <SubmitButton size="sm" variant="outline" className="h-9">Save</SubmitButton>
    </ActionForm>
  );
}
export function PartnerForm({ p }: { p?: PartnerAdmin }) {
  const router = useRouter();
  return (
    <ActionForm action={savePartnerAction} resetOnSuccess={!p} onSuccess={() => router.refresh()} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      <label className={label}>Account kind<input name="partner_role" readOnly={!!p} defaultValue={p?.partner_role ?? "pro"} className={cn(input, "mt-1", p && "bg-mist")} /></label>
      <label className={label}>Account id<input name="partner_id" type="number" required readOnly={!!p} defaultValue={p?.partner_id} className={cn(input, "mt-1", p && "bg-mist")} /></label>
      <label className={label}>Name<input name="display_name" required defaultValue={p?.display_name} className={cn(input, "mt-1")} /></label>
      <label className={label}>Type<input name="partner_type" defaultValue={p?.partner_type} placeholder="ca, lawyer…" className={cn(input, "mt-1")} /></label>
      <label className={label}>Takes categories<input name="categories" defaultValue={p?.categories} placeholder="empty = all" className={cn(input, "mt-1")} /></label>
      <label className={label}>States<input name="states" defaultValue={p?.states} placeholder="empty = anywhere" className={cn(input, "mt-1")} /></label>
      <label className={label}>Cities<input name="cities" defaultValue={p?.cities} placeholder="empty = anywhere" className={cn(input, "mt-1")} /></label>
      <label className={label}>Plan<input name="plan_key" defaultValue={p?.plan_key ?? "free"} className={cn(input, "mt-1")} /></label>
      <label className={label}>Rating<input name="rating" type="number" step="0.1" min={0} max={5} defaultValue={p?.rating ?? 0} className={cn(input, "mt-1")} /></label>
      <label className={label}>Max open cases<input name="max_open" type="number" min={1} defaultValue={p?.max_open ?? 10} className={cn(input, "mt-1")} /></label>
      <label className={label}>Active<select name="is_active" defaultValue={p?.is_active ?? 1} className={cn(input, "mt-1")}><option value="1">Yes</option><option value="0">No</option></select></label>
      <div className="flex items-end"><SubmitButton size="sm" variant={p ? "outline" : "dark"} className="h-9">{p ? "Save" : "Add partner"}</SubmitButton></div>
    </ActionForm>
  );
}
export function CreditsForm({ partners }: { partners: Opt[] }) {
  const router = useRouter();
  return (
    <ActionForm action={grantCreditsAction} resetOnSuccess onSuccess={() => router.refresh()} className="flex flex-wrap items-end gap-2">
      <label className={label}>Partner<select name="partner" required className={cn(input, "mt-1 w-56")} defaultValue=""><option value="" disabled>Choose…</option>{partners.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</select></label>
      <label className={label}>Credits (+/−)<input name="credits" type="number" required className={cn(input, "mt-1 w-24")} defaultValue={5} /></label>
      <SubmitButton size="sm" variant="dark" className="h-9">Give credits (this month)</SubmitButton>
    </ActionForm>
  );
}
