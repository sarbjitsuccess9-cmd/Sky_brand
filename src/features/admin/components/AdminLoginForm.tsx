"use client";

import { useActionState } from "react";
import { adminLoginAction } from "@/features/auth/actions";
import { Button } from "@/components/ui/Button";
import { Field, FormError, Input } from "@/components/ui/Form";

export function AdminLoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(adminLoginAction, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <FormError message={state?.error} />
      <Field label="Work email or username" htmlFor="admin-email">
        <Input id="admin-email" name="email" autoComplete="username" required defaultValue={state?.fields?.email} placeholder="admin@skybrand.in" />
      </Field>
      <Field label="Password" htmlFor="admin-password">
        <Input id="admin-password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      <Button type="submit" size="lg" className="w-full" disabled={pending} arrow>
        {pending ? "Checking…" : "Enter the console"}
      </Button>
    </form>
  );
}
