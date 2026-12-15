"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Pause, Play, ScanSearch, Square, X } from "lucide-react";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { filterInput } from "@/features/admin/components/AdminUI";
import { cn } from "@/lib/utils";
import {
  adjustWalletAction, bulkCampaignsAction, decideRefundAction, recordTopupAction, resolveFlagAction, reviewCampaignAction, saveAdSettingsAction,
  saveAdvertiserAction, saveSlotAction, scanFraudAction, sellerCampaignAction, setAdsSwitchAction, updateEnquiryAction,
} from "../actions";
import { AD_FORMATS, MODEL_NAME, POLICY_CHECKLIST, PRICE_MODELS, type AdvertiserRow, type SlotRow } from "../types";
import type { AdSettings } from "../settings";

const label = "mb-1 block text-[11px] font-semibold uppercase tracking-wider text-faint";

/* ── Kill switch & toggles ──────────────────────────────────────────────────────────── */
export function SwitchToggle({ flagKey, on, title, hint, danger }: { flagKey: string; on: boolean; title: string; hint: string; danger?: boolean }) {
  return (
    <ActionForm action={setAdsSwitchAction} className="flex items-start justify-between gap-4 rounded-2xl border border-line bg-white p-4">
      <input type="hidden" name="key" value={flagKey} />
      <input type="hidden" name="enabled" value={on ? "0" : "1"} />
      <div className="min-w-0">
        <p className="text-[14px] font-bold">{title} <span className={cn("ml-1 rounded-full px-2 py-0.5 text-[11px] font-bold", on ? "bg-ok/10 text-ok" : "bg-sale/10 text-sale")}>{on ? "ON" : "OFF"}</span></p>
        <p className="mt-0.5 text-[12.5px] text-muted">{hint}</p>
      </div>
      {danger && on ? <ConfirmButton confirmLabel="Switch off everywhere?">Turn off</ConfirmButton> : <SubmitButton variant={on ? "outline" : "primary"} size="sm">{on ? "Turn off" : "Turn on"}</SubmitButton>}
    </ActionForm>
  );
}

/* ── Review panel (campaign page and queue) ─────────────────────────────────────────── */
export function ReviewPanel({ id, status, compact }: { id: number; status: string; compact?: boolean }) {
  const reviewable = ["pending", "rejected", "draft"].includes(status);
  return (
    <ActionForm action={reviewCampaignAction} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      {reviewable && (
        <fieldset className="rounded-xl border border-line bg-mist/50 p-3">
          <legend className="px-1 text-[11px] font-bold uppercase tracking-wider text-faint">Policy check — tick all to approve</legend>
          <ul className={cn("grid gap-2", !compact && "sm:grid-cols-2")}>
            {POLICY_CHECKLIST.map((p) => (
              <li key={p.key}>
                <label className="flex cursor-pointer items-start gap-2 text-[13px]">
                  <input type="checkbox" name="check" value={p.key} className="mt-0.5 size-4 shrink-0 accent-[var(--color-brand)]" />
                  <span><b>{p.label}</b><span className="block text-[12px] text-muted">{p.hint}</span></span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
      <div>
        <label className={label} htmlFor={`note-${id}`}>Note to the advertiser {reviewable ? "(required to reject)" : "(optional)"}</label>
        <input id={`note-${id}`} name="note" maxLength={255} className={cn(filterInput, "w-full")} placeholder={reviewable ? "e.g. Please remove the phone number from the headline." : "Why you are pausing or ending this ad"} />
      </div>
      <div className="flex flex-wrap gap-2">
        {reviewable && <SubmitButton name="op" value="approve" variant="ok"><Check className="size-3.5" /> Approve</SubmitButton>}
        {["pending", "approved", "paused", "draft"].includes(status) && <SubmitButton name="op" value="reject" variant="danger"><X className="size-3.5" /> Send back</SubmitButton>}
        {status === "approved" && <SubmitButton name="op" value="pause" variant="outline"><Pause className="size-3.5" /> Pause</SubmitButton>}
        {status === "paused" && <SubmitButton name="op" value="resume" variant="outline"><Play className="size-3.5" /> Resume</SubmitButton>}
        {!["ended"].includes(status) && <SubmitButton name="op" value="end" variant="ghost"><Square className="size-3.5" /> End</SubmitButton>}
      </div>
    </ActionForm>
  );
}

/* ── Campaign table with bulk pause/resume ──────────────────────────────────────────── */
export function BulkCampaigns({ rows, children, canEdit }: { rows: { id: number }[]; children: React.ReactNode; canEdit: boolean }) {
  if (!canEdit || !rows.length) return <>{children}</>;
  return (
    <ActionForm action={bulkCampaignsAction}>
      {children}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-[12.5px] text-muted">With the ticked ads:</span>
        <SubmitButton name="op" value="pause" variant="outline" size="sm"><Pause className="size-3" /> Pause</SubmitButton>
        <SubmitButton name="op" value="resume" variant="outline" size="sm"><Play className="size-3" /> Resume</SubmitButton>
      </div>
    </ActionForm>
  );
}
export function RowCheck({ id }: { id: number }) {
  return <input type="checkbox" name="ids" value={id} aria-label={`Select campaign ${id}`} className="size-4 accent-[var(--color-brand)]" />;
}

/* ── Inventory / pricing ────────────────────────────────────────────────────────────── */
export function SlotEditor({ slot, highlightSlots, isNew }: { slot?: SlotRow; highlightSlots: string[]; isNew?: boolean }) {
  const formats = (slot?.formats ?? "image,text").split(",");
  return (
    <ActionForm action={saveSlotAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <input type="hidden" name="is_new" value={isNew ? "1" : "0"} />
      <div>
        <label className={label}>Name</label>
        <input name="label" required defaultValue={slot?.label} maxLength={100} className={cn(filterInput, "w-full")} />
      </div>
      <div>
        <label className={label}>Key {isNew ? "(optional)" : ""}</label>
        <input name="slot_key" defaultValue={slot?.slot_key} readOnly={!isNew} placeholder="auto from name" className={cn(filterInput, "w-full", !isNew && "bg-mist")} />
      </div>
      <div className="sm:col-span-2">
        <label className={label}>Where it shows</label>
        <input name="location" defaultValue={slot?.location} maxLength={120} className={cn(filterInput, "w-full")} placeholder="e.g. Home page · below the hero" />
      </div>
      <div className="sm:col-span-2 lg:col-span-4">
        <label className={label}>Description (shown on the rate card)</label>
        <input name="description" defaultValue={slot?.description ?? ""} maxLength={255} className={cn(filterInput, "w-full")} />
      </div>
      <div>
        <label className={label}>Priced</label>
        <select name="price_model" defaultValue={slot?.price_model ?? "cpm"} className={cn(filterInput, "w-full")}>{PRICE_MODELS.map((m) => <option key={m} value={m}>{MODEL_NAME[m]}</option>)}</select>
      </div>
      <div>
        <label className={label}>Rate (₹)</label>
        <input name="price" type="number" step="0.01" min="0.01" required defaultValue={slot?.price ?? ""} className={cn(filterInput, "w-full")} />
      </div>
      <div>
        <label className={label}>Size (px)</label>
        <div className="flex gap-1.5">
          <input name="width" type="number" min="50" defaultValue={slot?.width ?? 728} aria-label="Width" className={cn(filterInput, "w-full")} />
          <input name="height" type="number" min="30" defaultValue={slot?.height ?? 90} aria-label="Height" className={cn(filterInput, "w-full")} />
        </div>
      </div>
      <div>
        <label className={label}>Ads at once</label>
        <input name="max_ads" type="number" min="1" max="12" defaultValue={slot?.max_ads ?? 1} className={cn(filterInput, "w-full")} />
      </div>
      <div>
        <label className={label}>Formats</label>
        <div className="flex h-9 items-center gap-3 text-[13px]">
          {AD_FORMATS.map((f) => <label key={f} className="flex items-center gap-1 capitalize"><input type="checkbox" name="formats" value={f} defaultChecked={formats.includes(f)} className="accent-[var(--color-brand)]" />{f}</label>)}
        </div>
      </div>
      <div>
        <label className={label}>Same place as highlight</label>
        <select name="highlight_slot" defaultValue={slot?.highlight_slot ?? ""} className={cn(filterInput, "w-full")}>
          <option value="">None</option>
          {highlightSlots.map((h) => <option key={h} value={h}>{h}</option>)}
        </select>
      </div>
      <div>
        <label className={label}>Order</label>
        <input name="sort_order" type="number" defaultValue={slot?.sort_order ?? 0} className={cn(filterInput, "w-full")} />
      </div>
      <div className="flex items-end justify-between gap-3">
        <label className="flex h-9 items-center gap-2 text-[13px] font-medium"><input type="checkbox" name="is_active" defaultChecked={slot ? slot.is_active === 1 : true} className="size-4 accent-[var(--color-brand)]" /> Open for booking</label>
        <SubmitButton size="sm">{isNew ? "Add place" : "Save"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

/* ── Advertisers & wallet ───────────────────────────────────────────────────────────── */
export function AdvertiserForm({ advertiser, enquiryId, defaults }: { advertiser?: AdvertiserRow; enquiryId?: number; defaults?: { name?: string; email?: string; phone?: string; contact?: string } }) {
  return (
    <ActionForm action={saveAdvertiserAction} resetOnSuccess={!advertiser} className="grid gap-3 sm:grid-cols-2">
      {advertiser && <input type="hidden" name="id" value={advertiser.id} />}
      {enquiryId ? <input type="hidden" name="enquiry_id" value={enquiryId} /> : null}
      <div><label className={label}>Business name</label><input name="name" required defaultValue={advertiser?.name ?? defaults?.name} maxLength={160} className={cn(filterInput, "w-full")} /></div>
      <div><label className={label}>Contact person</label><input name="contact_name" defaultValue={advertiser?.contact_name ?? defaults?.contact ?? ""} maxLength={120} className={cn(filterInput, "w-full")} /></div>
      <div><label className={label}>E-mail (for staff only)</label><input name="contact_email" type="email" defaultValue={advertiser?.contact_email ?? defaults?.email ?? ""} className={cn(filterInput, "w-full")} /></div>
      <div><label className={label}>Phone (for staff only)</label><input name="contact_phone" defaultValue={advertiser?.contact_phone ?? defaults?.phone ?? ""} className={cn(filterInput, "w-full")} /></div>
      <div><label className={label}>GSTIN</label><input name="gstin" defaultValue={advertiser?.gstin ?? ""} maxLength={20} className={cn(filterInput, "w-full uppercase")} /></div>
      {advertiser && (
        <div><label className={label}>Account</label>
          <select name="status" defaultValue={advertiser.status} className={cn(filterInput, "w-full")}><option value="active">Active</option><option value="suspended">Suspended (ads stop)</option></select>
        </div>
      )}
      <div className="sm:col-span-2"><label className={label}>Staff notes (never shown to the advertiser)</label><textarea name="notes" defaultValue={advertiser?.notes ?? ""} rows={2} className={cn(filterInput, "h-auto w-full py-2")} /></div>
      <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
        {advertiser ? <label className="flex items-center gap-2 text-[13px] font-medium"><input type="checkbox" name="trusted" defaultChecked={advertiser.trusted === 1} className="size-4 accent-[var(--color-brand)]" /> Trusted — ads can skip review when auto-approve is on</label> : <span className="text-[12.5px] text-muted">For businesses that are not on Sky Brand yet.</span>}
        <SubmitButton>{advertiser ? "Save advertiser" : "Create advertiser"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function RecordTopupForm({ advertiserId, gst }: { advertiserId: number; gst: number }) {
  return (
    <ActionForm action={recordTopupAction} resetOnSuccess className="grid gap-2 sm:grid-cols-[1fr_90px_1.4fr_auto] sm:items-end">
      <input type="hidden" name="advertiser_id" value={advertiserId} />
      <div><label className={label}>Received (₹, before GST)</label><input name="amount" type="number" step="0.01" min="1" required className={cn(filterInput, "w-full")} /></div>
      <div><label className={label}>GST %</label><input name="gst_percent" type="number" step="0.01" min="0" max="28" defaultValue={gst} className={cn(filterInput, "w-full")} /></div>
      <div><label className={label}>Reference</label><input name="reference" maxLength={120} placeholder="UPI / bank reference" className={cn(filterInput, "w-full")} /></div>
      <SubmitButton>Add to wallet</SubmitButton>
    </ActionForm>
  );
}
export function AdjustWalletForm({ advertiserId, canDebit }: { advertiserId: number; canDebit: boolean }) {
  return (
    <ActionForm action={adjustWalletAction} resetOnSuccess className="grid gap-2 sm:grid-cols-[150px_1fr_auto] sm:items-end">
      <input type="hidden" name="advertiser_id" value={advertiserId} />
      <div><label className={label}>Amount (₹){canDebit ? ", − to take off" : ""}</label><input name="amount" type="number" step="0.01" required min={canDebit ? undefined : "0.01"} className={cn(filterInput, "w-full")} /></div>
      <div><label className={label}>Reason (the advertiser sees it)</label><input name="reason" required minLength={5} maxLength={200} className={cn(filterInput, "w-full")} /></div>
      <SubmitButton variant="outline">Adjust</SubmitButton>
    </ActionForm>
  );
}

export function RefundDecision({ id, status, canApprove }: { id: number; status: string; canApprove: boolean }) {
  if (status === "paid" || status === "rejected") return <span className="text-[12px] capitalize text-muted">{status}</span>;
  return (
    <ActionForm action={decideRefundAction} className="flex flex-wrap items-center gap-1.5">
      <input type="hidden" name="id" value={id} />
      <input name="note" placeholder="Note" maxLength={255} aria-label="Note" className={cn(filterInput, "w-32")} />
      {status === "requested" && canApprove && <SubmitButton name="op" value="approve" variant="ok" size="sm">Approve</SubmitButton>}
      {status === "requested" && <SubmitButton name="op" value="reject" variant="danger" size="sm">Decline</SubmitButton>}
      {status === "approved" && <SubmitButton name="op" value="paid" variant="primary" size="sm">Mark paid out</SubmitButton>}
    </ActionForm>
  );
}

/* ── Fraud ──────────────────────────────────────────────────────────────────────────── */
export function FlagActions({ id, hasCampaign, canSuspend }: { id: number; hasCampaign: boolean; canSuspend: boolean }) {
  return (
    <ActionForm action={resolveFlagAction} className="flex flex-wrap gap-1.5">
      <input type="hidden" name="id" value={id} />
      {hasCampaign && <SubmitButton name="op" value="pause" variant="outline" size="sm"><Pause className="size-3" /> Pause ad</SubmitButton>}
      {canSuspend && <SubmitButton name="op" value="suspend" variant="danger" size="sm">Suspend advertiser</SubmitButton>}
      <SubmitButton name="op" value="dismiss" variant="ghost" size="sm">Looks fine</SubmitButton>
    </ActionForm>
  );
}
export function ScanButton() {
  return (
    <ActionForm action={scanFraudAction}>
      <SubmitButton variant="outline"><ScanSearch className="size-3.5" /> Scan for odd traffic now</SubmitButton>
    </ActionForm>
  );
}

/* ── Settings ───────────────────────────────────────────────────────────────────────── */
export function SettingsForm({ settings, help }: { settings: AdSettings; help: Record<string, string> }) {
  return (
    <ActionForm action={saveAdSettingsAction} className="grid gap-3 sm:grid-cols-2">
      {(Object.keys(settings) as (keyof AdSettings)[]).map((k) => (
        <div key={k}>
          <label className="mb-1 block text-[12.5px] font-medium" htmlFor={`s-${k}`}>{help[k]}</label>
          <input id={`s-${k}`} name={k} type="number" step="any" min="0" defaultValue={settings[k]} className={cn(filterInput, "w-full")} />
        </div>
      ))}
      <div className="sm:col-span-2"><SubmitButton>Save settings</SubmitButton></div>
    </ActionForm>
  );
}

/* ── Enquiries ──────────────────────────────────────────────────────────────────────── */
export function EnquiryActions({ id, status, note }: { id: number; status: string; note: string | null }) {
  return (
    <ActionForm action={updateEnquiryAction} className="flex flex-wrap items-center gap-1.5">
      <input type="hidden" name="id" value={id} />
      <select name="status" defaultValue={status} aria-label="Status" className={cn(filterInput, "w-32")}>
        <option value="new">New</option><option value="contacted">Contacted</option><option value="converted">Converted</option><option value="closed">Closed</option>
      </select>
      <input name="staff_note" defaultValue={note ?? ""} placeholder="Note" maxLength={255} aria-label="Note" className={cn(filterInput, "w-40")} />
      <SubmitButton variant="outline" size="sm">Save</SubmitButton>
    </ActionForm>
  );
}

/* ── Seller Hub campaigns ───────────────────────────────────────────────────────────── */
export function SellerCampaignControls({ id, status }: { id: number; status: string }) {
  if (status === "ended") return <span className="text-[12px] text-muted">Ended</span>;
  return (
    <ActionForm action={sellerCampaignAction} className="flex gap-1.5">
      <input type="hidden" name="id" value={id} />
      {status === "active" && <SubmitButton name="op" value="pause" variant="outline" size="sm"><Pause className="size-3" /> Pause</SubmitButton>}
      {status === "paused" && <SubmitButton name="op" value="resume" variant="outline" size="sm"><Play className="size-3" /> Resume</SubmitButton>}
      <SubmitButton name="op" value="end" variant="ghost" size="sm">End</SubmitButton>
    </ActionForm>
  );
}

/** Expandable block so long admin forms stay tidy. */
export function Disclosure({ title, children, open }: { title: string; children: React.ReactNode; open?: boolean }) {
  const [o, setO] = useState(Boolean(open));
  return (
    <div className="rounded-2xl border border-line bg-white">
      <button type="button" onClick={() => setO(!o)} aria-expanded={o} className="flex w-full items-center justify-between px-4 py-3 text-left text-[14px] font-semibold">
        {title}<span className="text-[12px] text-muted">{o ? "Hide" : "Show"}</span>
      </button>
      {o && <div className="border-t border-line p-4">{children}</div>}
    </div>
  );
}

export function CampaignLink({ id, children }: { id: number; children: React.ReactNode }) {
  return <Link href={`/admin/ads/campaigns/${id}`} className="font-semibold text-brand hover:underline">{children}</Link>;
}
