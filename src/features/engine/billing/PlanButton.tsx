"use client";

import { useActionState } from "react";
import { requestPlanAction } from "./actions";
import { SubmitButton, useActionToast } from "../shared/client";

export function PlanButton({ planId, label, variant }: { planId: string; label: string; variant: "primary" | "outline" | "light" }) {
  const [state, action] = useActionState(requestPlanAction, undefined);
  useActionToast(state);
  return (
    <form action={action}>
      <input type="hidden" name="plan_id" value={planId} />
      <SubmitButton variant={variant} className="w-full">
        {state?.ok ? "Requested ✓" : label}
      </SubmitButton>
    </form>
  );
}
