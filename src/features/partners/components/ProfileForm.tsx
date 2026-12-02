"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, FormError, Input } from "@/components/ui/Form";
import { updateFranchiseProfile, updateNetworkProfile } from "../actions";

type FieldDef = { name: string; label: string; value: string | null; type?: string; placeholder?: string };

/** Small "edit my details" form used on the network and franchise dashboards. */
export function ProfileForm({ kind, fields }: { kind: "network" | "franchise"; fields: FieldDef[] }) {
  const [state, action, pending] = useActionState(kind === "network" ? updateNetworkProfile : updateFranchiseProfile, undefined);
  return (
    <form action={action} className="space-y-3">
      <FormError message={state?.error} />
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map((f) => (
          <Field key={f.name} label={f.label} htmlFor={`pf-${f.name}`}>
            <Input id={`pf-${f.name}`} name={f.name} type={f.type ?? "text"} defaultValue={f.value ?? ""} placeholder={f.placeholder} />
          </Field>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save my details"}
        </Button>
        {state?.ok && <span className="text-[13px] font-semibold text-ok">{state.message}</span>}
      </div>
    </form>
  );
}
