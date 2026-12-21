"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { useActionToast, SubmitButton } from "@/features/engine/shared/client";
import { Input } from "@/components/ui/Form";
import { cancelOwnBookingAction, respondQuoteAction } from "../actions";

/** Customer actions on /booking/<code>. The last 4 digits of the booking phone are the second factor. */
export function CustomerActions({ code, mode }: { code: string; mode: "quote" | "cancel" }) {
  const router = useRouter();
  const [q, qa] = useActionState(respondQuoteAction, undefined);
  const [c, ca] = useActionState(cancelOwnBookingAction, undefined);
  useActionToast(q, () => router.refresh());
  useActionToast(c, () => router.refresh());
  const err = (mode === "quote" ? q : c);
  return (
    <form action={mode === "quote" ? qa : ca} className="mt-4 grid gap-3 rounded-2xl bg-mist p-4">
      <input type="hidden" name="code" value={code} />
      <label className="text-[13px] font-medium">Last 4 digits of the phone number you used
        <Input name="phone_tail" inputMode="numeric" maxLength={4} minLength={4} required className="mt-1 w-32 tracking-[0.3em]" autoComplete="off" />
      </label>
      {err?.ok === false && <p role="alert" className="text-[13px] font-semibold text-sale">{err.error}</p>}
      <div className="flex flex-wrap gap-2">
        {mode === "quote" ? (
          <>
            <button name="to" value="accept" className="h-11 rounded-xl bg-brand px-5 text-[14px] font-semibold text-white">Accept this quote</button>
            <button name="to" value="decline" className="h-11 rounded-xl border border-line bg-white px-5 text-[14px] font-semibold">Decline</button>
          </>
        ) : <SubmitButton variant="danger">Cancel this booking</SubmitButton>}
      </div>
    </form>
  );
}
