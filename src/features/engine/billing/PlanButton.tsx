"use client";

import { useActionState } from "react";
import { startFreePlanAction } from "./actions";
import { SubmitButton, useActionToast } from "../shared/client";

/** "Start Ignite — 2 months free": activates the plan's free months (server checks they're still available). */
export function FreePlanButton({ planId, label, variant }: { planId: string; label: string; variant: "primary" | "outline" | "light" }) {
  const [state, action] = useActionState(startFreePlanAction, undefined);
  useActionToast(state);
  return (
    <form action={action}>
      <input type="hidden" name="plan_id" value={planId} />
      <SubmitButton variant={variant} className="w-full">
        {state?.ok ? "Activated ✓" : label}
      </SubmitButton>
    </form>
  );
}
