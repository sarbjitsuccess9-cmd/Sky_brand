"use client";

import { useActionState, useState } from "react";
import { setupPasswordAction } from "@/features/admin/staff/setupActions";
import { Button } from "@/components/ui/Button";
import { Field, FormError, Input } from "@/components/ui/Form";

export function SetupPasswordForm({ token, email }: { token: string; email: string }) {
  const [state, action, pending] = useActionState(setupPasswordAction, undefined);
  // controlled so React 19's post-action form reset does not clear the boxes when the server says "too weak"
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <input type="text" name="username" value={email} readOnly autoComplete="username" className="sr-only" tabIndex={-1} aria-hidden="true" />
      <FormError message={state?.error} />
      <Field label="New password" htmlFor="sp-pw" hint="At least 12 characters, with letters and a number. A phrase of a few words is easy to remember and hard to guess.">
        <Input id="sp-pw" name="password" type="password" autoComplete="new-password" required minLength={12} value={pw} onChange={(e) => setPw(e.target.value)} />
      </Field>
      <Field label="Type it again" htmlFor="sp-pw2">
        <Input id="sp-pw2" name="confirm" type="password" autoComplete="new-password" required minLength={12} value={pw2} onChange={(e) => setPw2(e.target.value)} />
      </Field>
      <Button type="submit" size="lg" className="w-full" disabled={pending} arrow>{pending ? "Saving…" : "Save password"}</Button>
    </form>
  );
}
