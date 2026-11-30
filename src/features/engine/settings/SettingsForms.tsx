"use client";

import { useActionState, useRef } from "react";
import { Field, FormError, Input } from "@/components/ui/Form";
import { changePasswordAction, saveAccountAction } from "./actions";
import { SubmitButton, useActionToast } from "../shared/client";

export function AccountForm({ name, mobile, email }: { name: string; mobile: string; email: string }) {
  const [state, action] = useActionState(saveAccountAction, undefined);
  useActionToast(state);
  return (
    <form action={action} className="space-y-4">
      <FormError message={state?.error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name" htmlFor="a-name">
          <Input id="a-name" name="name" defaultValue={name} required autoComplete="name" />
        </Field>
        <Field label="Mobile" htmlFor="a-mobile" hint="Used for order alerts and your advisor's calls.">
          <Input id="a-mobile" name="mobile" type="tel" defaultValue={mobile} autoComplete="tel" />
        </Field>
        <Field label="Email" htmlFor="a-email" hint="Contact support to change your login email." className="sm:col-span-2">
          <Input id="a-email" value={email} disabled readOnly />
        </Field>
      </div>
      <div className="flex justify-end">
        <SubmitButton>Save details</SubmitButton>
      </div>
    </form>
  );
}

export function PasswordForm({ googleOnly }: { googleOnly: boolean }) {
  const [state, action] = useActionState(changePasswordAction, undefined);
  const form = useRef<HTMLFormElement>(null);
  useActionToast(state, () => form.current?.reset());
  return (
    <form ref={form} action={action} className="space-y-4">
      <FormError message={state?.error} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Current password" htmlFor="pw-cur" hint={googleOnly ? "Leave empty if you only sign in with Google." : undefined}>
          <Input id="pw-cur" name="current" type="password" autoComplete="current-password" required={!googleOnly} />
        </Field>
        <Field label="New password" htmlFor="pw-new" hint="8+ characters.">
          <Input id="pw-new" name="next" type="password" autoComplete="new-password" required minLength={8} />
        </Field>
        <Field label="Repeat new password" htmlFor="pw-conf">
          <Input id="pw-conf" name="confirm" type="password" autoComplete="new-password" required minLength={8} />
        </Field>
      </div>
      <div className="flex justify-end">
        <SubmitButton variant="dark">Update password</SubmitButton>
      </div>
    </form>
  );
}
