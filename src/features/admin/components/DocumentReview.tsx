"use client";

import { updateRegistration } from "../actions";
import { ActionForm, SubmitButton } from "./ActionForm";

const input = "h-9 w-full rounded-xl border border-line bg-white px-3 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";

/** Inline review form for one user_registrations row. */
export function DocumentReview({ id, status, number, notes }: { id: number; status: string; number: string | null; notes: string | null }) {
  return (
    <ActionForm action={updateRegistration} className="grid gap-2 sm:grid-cols-[150px_1fr] lg:grid-cols-[150px_180px_1fr_auto] lg:items-center">
      <input type="hidden" name="id" value={id} />
      <select name="status" defaultValue={status === "pending" ? "approved" : status} className={input} aria-label="Decision">
        <option value="approved">Approve</option>
        <option value="completed">Mark completed</option>
        <option value="rejected">Needs changes</option>
        <option value="pending">Back to pending</option>
      </select>
      <input name="registration_number" defaultValue={number ?? ""} placeholder="Registration no." className={input} aria-label="Registration number" />
      <input name="notes" defaultValue={notes ?? ""} placeholder="Note to the entrepreneur (required if changes needed)" className={`${input} sm:col-span-2 lg:col-span-1`} aria-label="Notes" />
      <SubmitButton size="sm" variant="dark" className="sm:col-span-2 lg:col-span-1">
        Save & notify
      </SubmitButton>
    </ActionForm>
  );
}
