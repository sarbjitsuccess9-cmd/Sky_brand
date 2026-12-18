"use client";

import { useActionState, useState } from "react";
import { adminLoginAction } from "@/features/auth/actions";
import { Button } from "@/components/ui/Button";
import { Field, FormError, Input } from "@/components/ui/Form";

export function AdminLoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(adminLoginAction, undefined);
  // controlled, so React 19's post-action form reset does not wipe the password between the password step and the 2-step code step
  const [password, setPassword] = useState("");
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <FormError message={state?.error} />
      <Field label="Work email or username" htmlFor="admin-email">
        <Input id="admin-email" name="email" autoComplete="username" required defaultValue={state?.fields?.email} placeholder="name@company" spellCheck={false} autoCapitalize="none" />
      </Field>
      <Field label="Password" htmlFor="admin-password">
        <Input id="admin-password" name="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      {state?.fields?.needCode && (
        <Field label="2-step code" htmlFor="admin-code" hint="The 6-digit code from your authenticator app, or a recovery code.">
          <Input id="admin-code" name="code" inputMode="numeric" autoComplete="one-time-code" autoFocus required placeholder="123 456" />
        </Field>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={pending} arrow>
        {pending ? "Checking…" : "Enter the console"}
      </Button>
    </form>
  );
}
