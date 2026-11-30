"use client";

import { updateOrderStatus } from "../actions";
import { ActionForm, SubmitButton } from "./ActionForm";

const input = "h-10 w-full rounded-xl border border-line bg-white px-3 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";

export function OrderStatusForm({
  id,
  current,
  currentLabel,
  next,
  tracking,
}: {
  id: number;
  current: number;
  currentLabel: string;
  next: { value: number; label: string }[];
  tracking: string | null;
}) {
  return (
    <ActionForm action={updateOrderStatus} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <label className="block text-[12px] font-medium text-muted">
        Move to
        <select name="status" defaultValue={next[0]?.value ?? current} className={`${input} mt-1`}>
          <option value={current}>Keep as {currentLabel}</option>
          {next.map((n) => (
            <option key={n.value} value={n.value}>
              {n.label}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-[12px] font-medium text-muted">
        Tracking ID
        <input name="tracking_id" defaultValue={tracking ?? ""} placeholder="e.g. DELHIVERY 1490 2231 77" className={`${input} mt-1`} />
      </label>
      <label className="block text-[12px] font-medium text-muted">
        Note (shown in history)
        <input name="notes" placeholder="Handed to courier at Pune hub" className={`${input} mt-1`} />
      </label>
      <SubmitButton className="w-full" variant="dark">
        Update order
      </SubmitButton>
      {next.length === 0 && <p className="text-[12px] text-muted">This order is closed — you can still add a note or tracking ID.</p>}
    </ActionForm>
  );
}
