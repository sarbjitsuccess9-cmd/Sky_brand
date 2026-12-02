"use client";

import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { cn } from "@/lib/utils";
import { adminSaveFreeWindowAction, adminSavePlatformsAction, adminToggleExpertAction, adminUpdateBookingAction } from "../actions";
import { BOOKING_STATUSES, PLATFORMS, type ExpertPlatform } from "../types";

const input = "h-9 w-full rounded-xl border border-line bg-white px-3 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
const label = "block text-[11px] font-medium uppercase tracking-wider text-faint";

export function BookingAdminForm({ id, status, note }: { id: number; status: string; note: string | null }) {
  return (
    <ActionForm action={adminUpdateBookingAction} className="grid gap-2 sm:grid-cols-[150px_1fr_auto] sm:items-end">
      <input type="hidden" name="id" value={id} />
      <label className={label}>
        Status
        <select name="status" defaultValue={status === "requested" ? "confirmed" : status} className={`${input} mt-1`}>
          {BOOKING_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s[0]!.toUpperCase() + s.slice(1)}
            </option>
          ))}
        </select>
      </label>
      <label className={label}>
        Note to the member (link, address…)
        <input name="staff_note" defaultValue={note ?? ""} maxLength={500} placeholder="e.g. Zoom link: …" className={`${input} mt-1`} />
      </label>
      <SubmitButton size="sm" variant="dark">
        Save
      </SubmitButton>
    </ActionForm>
  );
}

export function ExpertFlagToggle({ id, flag, on, onLabel, offLabel }: { id: number; flag: "is_active" | "free_first_session"; on: boolean; onLabel: string; offLabel: string }) {
  return (
    <ActionForm action={adminToggleExpertAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="flag" value={flag} />
      <button
        type="submit"
        className={cn(
          "inline-flex h-7 items-center rounded-full px-2.5 text-[11px] font-semibold ring-1 ring-inset transition hover:scale-[1.03] active:scale-95",
          on ? "bg-ok/10 text-ok ring-ok/25" : "bg-white text-faint ring-line hover:text-ink",
        )}
      >
        {on ? onLabel : offLabel}
      </button>
    </ActionForm>
  );
}

export function PlatformPricesForm({ id, platforms }: { id: number; platforms: (ExpertPlatform & { is_active: boolean })[] }) {
  return (
    <ActionForm action={adminSavePlatformsAction} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      {PLATFORMS.map((p) => {
        const cur = platforms.find((x) => x.platform === p.key);
        return (
          <div key={p.key} className="grid grid-cols-[96px_90px_1fr] items-center gap-2">
            <label className="flex items-center gap-1.5 text-[12px] font-medium">
              <input type="checkbox" name={`active_${p.key}`} defaultChecked={!!cur?.is_active} className="size-4 accent-brand" /> {p.short}
            </label>
            <input name={`price_${p.key}`} type="number" min={0} step={50} defaultValue={cur ? Math.round(cur.price_per_hour) : ""} placeholder="₹/hr" aria-label={`${p.label} price per hour`} className={input} />
            <input name={`details_${p.key}`} defaultValue={cur?.details ?? ""} maxLength={255} placeholder="Details / address" aria-label={`${p.label} details`} className={input} />
          </div>
        );
      })}
      <div className="flex justify-end">
        <SubmitButton size="sm">Save prices</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function FreeWindowForm({ days }: { days: number }) {
  return (
    <ActionForm action={adminSaveFreeWindowAction} className="flex items-end gap-2">
      <label className={`${label} flex-1`}>
        Free first session for new members (days after sign-up, 0 = off)
        <input name="days" type="number" min={0} max={365} defaultValue={days} className={`${input} mt-1`} />
      </label>
      <SubmitButton size="sm" variant="dark">
        Save
      </SubmitButton>
    </ActionForm>
  );
}
