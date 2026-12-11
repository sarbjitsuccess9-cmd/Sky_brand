"use client";

import { parseFeatures } from "@/lib/format";
import { Send, Trash2 } from "lucide-react";
import {
  deleteSetting,
  replyMessage,
  savePlan,
  saveSetting,
  saveTrialSettings,
  setSubscriberStatus,
  toggleModuleFlag,
  updateLeadStatus,
  updateMeeting,
  updateModule,
} from "../actions";
import { ActionForm, ConfirmButton, SubmitButton } from "./ActionForm";
import { LEAD_STATUSES, MEETING_STATUSES, PLANS } from "../types";
import type { PlanRow } from "../queries";
import { cn } from "@/lib/utils";

const input = "h-9 w-full rounded-xl border border-line bg-white px-3 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
const label = "block text-[11px] font-medium uppercase tracking-wider text-faint";

/* ── Business types ───────────────────────────────────────────────────────────────── */
export function ModuleToggle({ id, flag, on, onLabel, offLabel }: { id: number; flag: "is_active" | "is_featured"; on: boolean; onLabel: string; offLabel: string }) {
  return (
    <ActionForm action={toggleModuleFlag}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="flag" value={flag} />
      <button
        type="submit"
        className={cn(
          "inline-flex h-7 items-center rounded-full px-2.5 text-[11px] font-semibold ring-1 ring-inset transition hover:scale-[1.03] active:scale-95",
          on ? (flag === "is_active" ? "bg-ok/10 text-ok ring-ok/25" : "bg-gold/15 text-[#9a6400] ring-gold/40") : "bg-white text-faint ring-line hover:text-ink",
        )}
      >
        {on ? onLabel : offLabel}
      </button>
    </ActionForm>
  );
}

export function ModuleEdit({ m, categories }: { m: { id: number; name: string; description: string | null; category: string | null; tags: string | null }; categories: string[] }) {
  return (
    <details>
      <summary className="cursor-pointer list-none text-[12px] font-semibold text-brand marker:hidden">Edit</summary>
      <ActionForm action={updateModule} className="mt-2 grid w-[min(520px,80vw)] gap-2 sm:grid-cols-2">
        <input type="hidden" name="id" value={m.id} />
        <label className={label}>
          Name
          <input name="name" defaultValue={m.name} className={`${input} mt-1`} />
        </label>
        <label className={label}>
          Group
          <input name="category" list="module-cats" defaultValue={m.category ?? ""} className={`${input} mt-1`} />
          <datalist id="module-cats">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        <label className={`${label} sm:col-span-2`}>
          Description
          <input name="description" defaultValue={m.description ?? ""} className={`${input} mt-1`} />
        </label>
        <label className={`${label} sm:col-span-2`}>
          Search tags
          <input name="tags" defaultValue={m.tags ?? ""} className={`${input} mt-1`} />
        </label>
        <SubmitButton size="sm" variant="dark" className="sm:col-span-2">
          Save
        </SubmitButton>
      </ActionForm>
    </details>
  );
}

/* ── Plans ────────────────────────────────────────────────────────────────────────── */
export function PlanForm({ p }: { p: PlanRow }) {
  // mysql2 hands JSON columns back already parsed (array/object); older rows may hold a plain string — parseFeatures copes with all of them.
  const features = parseFeatures(p.plan_features);
  return (
    <ActionForm action={savePlan} className="space-y-2.5">
      <input type="hidden" name="id" value={p.id} />
      <div className="grid grid-cols-[1fr_110px_90px] gap-2">
        <label className={label}>
          Name
          <input name="plan_name" defaultValue={p.plan_name} className={`${input} mt-1`} />
        </label>
        <label className={label}>
          Price ₹
          <input name="plan_price" defaultValue={p.plan_price} inputMode="decimal" className={`${input} mt-1`} />
        </label>
        <label className={label}>
          Months
          <input name="plan_duration_months" defaultValue={p.plan_duration_months} inputMode="numeric" className={`${input} mt-1`} />
        </label>
      </div>
      <label className={label}>
        Features (one per line)
        <textarea name="plan_features" rows={6} defaultValue={features.join("\n")} className={`${input} mt-1 h-auto py-2 normal-case tracking-normal`} />
      </label>
      <label className={label}>
        Tagline (shown under the name on /you)
        <input name="tagline" defaultValue={p.tagline ?? ""} className={`${input} mt-1 normal-case tracking-normal`} />
      </label>
      <div className="grid grid-cols-[110px_1fr_90px] gap-2">
        <label className={label}>
          Free months
          <input name="free_months" type="number" min={0} max={24} defaultValue={p.free_months ?? 0} className={`${input} mt-1`} />
        </label>
        <label className={label}>
          Badge
          <input name="badge" defaultValue={p.badge ?? ""} placeholder="e.g. Most chosen" className={`${input} mt-1 normal-case tracking-normal`} />
        </label>
        <label className={label}>
          Order
          <input name="sort_order" type="number" defaultValue={p.sort_order ?? 0} className={`${input} mt-1`} />
        </label>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px]">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="on_site" defaultChecked={p.on_site === 1} className="size-4 accent-brand" /> Show on /you &amp; Billing
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="is_featured" defaultChecked={p.is_featured === 1} className="size-4 accent-brand" /> Highlight
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="contact_only" defaultChecked={p.contact_only === 1} className="size-4 accent-brand" /> &ldquo;Let&rsquo;s talk&rdquo; instead of price
        </label>
      </div>
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" name="is_active" defaultChecked={p.is_active === 1} className="size-4 accent-brand" /> Offered to new sign-ups
        </label>
        <SubmitButton size="sm" variant="dark">
          Save plan
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

export function TrialSettingsForm({ months, plan }: { months: string; plan: string }) {
  return (
    <ActionForm action={saveTrialSettings} className="flex flex-wrap items-end gap-3">
      <label className={label}>
        Free months for new entrepreneurs
        <input name="free_trial_months" type="number" min={0} max={24} defaultValue={months} className={`${input} mt-1 w-40`} />
      </label>
      <label className={label}>
        Plan during the trial
        <select name="trial_plan" defaultValue={plan} className={`${input} mt-1 w-44`}>
          {PLANS.map((p) => (
            <option key={p} value={p}>
              {p[0]!.toUpperCase() + p.slice(1)}
            </option>
          ))}
        </select>
      </label>
      <SubmitButton size="md">Save trial</SubmitButton>
    </ActionForm>
  );
}

/* ── Meetings ─────────────────────────────────────────────────────────────────────── */
export function MeetingForm({
  id,
  status,
  advisorId,
  scheduledAt,
  advisors,
}: {
  id: number;
  status: string;
  advisorId: number | null;
  scheduledAt: string;
  advisors: { id: number; name: string }[];
}) {
  return (
    <ActionForm action={updateMeeting} className="grid gap-2 sm:grid-cols-[140px_160px_190px_auto] sm:items-end">
      <input type="hidden" name="id" value={id} />
      <label className={label}>
        Status
        <select name="status" defaultValue={status === "requested" ? "confirmed" : status} className={`${input} mt-1`}>
          {MEETING_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s[0]!.toUpperCase() + s.slice(1)}
            </option>
          ))}
        </select>
      </label>
      <label className={label}>
        Advisor
        <select name="advisor_id" defaultValue={advisorId ?? ""} className={`${input} mt-1`}>
          <option value="">Unassigned</option>
          {advisors.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </label>
      <label className={label}>
        When
        <input type="datetime-local" name="scheduled_at" defaultValue={scheduledAt.slice(0, 16).replace(" ", "T")} className={`${input} mt-1`} />
      </label>
      <SubmitButton size="sm" variant="dark">
        Save
      </SubmitButton>
    </ActionForm>
  );
}

/* ── Messages ─────────────────────────────────────────────────────────────────────── */
export function ReplyForm({ userId, name }: { userId: number; name: string }) {
  return (
    <ActionForm action={replyMessage} resetOnSuccess className="flex items-end gap-2">
      <input type="hidden" name="user_id" value={userId} />
      <textarea
        name="body"
        required
        rows={2}
        placeholder={`Reply to ${name.split(" ")[0]} as the Sky team…`}
        className="min-h-12 flex-1 resize-none rounded-2xl border border-line bg-white px-4 py-3 text-[14px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
        }}
      />
      <SubmitButton className="h-12 px-5">
        <Send className="size-4" /> Send
      </SubmitButton>
    </ActionForm>
  );
}

/* ── Leads ────────────────────────────────────────────────────────────────────────── */
export function LeadStatusForm({ id, status }: { id: number; status: string }) {
  return (
    <ActionForm action={updateLeadStatus} className="flex items-center gap-1">
      <input type="hidden" name="id" value={id} />
      {LEAD_STATUSES.map((s) => (
        <SubmitButton key={s} name="status" value={s} size="xs" variant={status === s ? "dark" : "outline"}>
          {s[0]!.toUpperCase() + s.slice(1)}
        </SubmitButton>
      ))}
    </ActionForm>
  );
}

/* ── Settings ─────────────────────────────────────────────────────────────────────── */
export function SettingRow({ k, value }: { k: string; value: string }) {
  const long = value.length > 60;
  return (
    <div className="grid gap-2 py-2.5 sm:grid-cols-[220px_1fr_auto] sm:items-center">
      <code className="truncate font-mono text-[12px] font-semibold text-ink">{k}</code>
      <ActionForm action={saveSetting} className="flex items-center gap-2">
        <input type="hidden" name="key" value={k} />
        {long ? (
          <textarea name="value" defaultValue={value} rows={2} className={`${input} h-auto py-2`} />
        ) : (
          <input name="value" defaultValue={value} className={input} />
        )}
        <SubmitButton size="sm" variant="outline">
          Save
        </SubmitButton>
      </ActionForm>
      <ActionForm action={deleteSetting}>
        <input type="hidden" name="key" value={k} />
        <ConfirmButton confirmLabel="Delete?">
          <Trash2 className="size-3.5" />
        </ConfirmButton>
      </ActionForm>
    </div>
  );
}

export function NewSettingForm() {
  return (
    <ActionForm action={saveSetting} resetOnSuccess className="grid gap-2">
      <input name="key" required placeholder="new_setting_key" className={`${input} font-mono`} />
      <input name="value" placeholder="Value" className={input} />
      <SubmitButton size="md">Add setting</SubmitButton>
    </ActionForm>
  );
}

export function SubscriberToggle({ id, active }: { id: number; active: boolean }) {
  return (
    <ActionForm action={setSubscriberStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={active ? "0" : "1"} />
      <SubmitButton size="xs" variant={active ? "ghost" : "outline"}>
        {active ? "Unsubscribe" : "Resubscribe"}
      </SubmitButton>
    </ActionForm>
  );
}
