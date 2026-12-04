"use client";

import { useActionState } from "react";
import { setEnquiryStatusAction } from "./actions";
import { useActionToast } from "../shared/client";

export function EnquiryStatus({ id, status }: { id: number; status: string }) {
  const [state, action, pending] = useActionState(setEnquiryStatusAction, undefined);
  useActionToast(state);
  const next = status === "new" ? [["contacted", "Mark contacted"]] : status === "contacted" ? [["closed", "Close"], ["new", "Reopen"]] : [["new", "Reopen"]];
  return (
    <form action={action} className="flex gap-1.5">
      <input type="hidden" name="id" value={id} />
      {next.map(([v, l]) => (
        <button key={v} name="status" value={v} disabled={pending} className="h-8 rounded-full border border-line bg-white px-3 text-[12px] font-semibold hover:border-ink disabled:opacity-50">
          {l}
        </button>
      ))}
    </form>
  );
}
