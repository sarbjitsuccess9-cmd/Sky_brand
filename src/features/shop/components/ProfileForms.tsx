"use client";

import { useActionState } from "react";
import { changePasswordAction, updateProfileAction } from "../actions";
import { Button } from "@/components/ui/Button";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/Form";

type P = { firstname: string; lastname: string; email: string; contact: string; gender: string; address: string; google: boolean };

export function ProfileForms({ p }: { p: P }) {
  const [s1, a1, pend1] = useActionState(updateProfileAction, undefined);
  const [s2, a2, pend2] = useActionState(changePasswordAction, undefined);
  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <form action={a1} className="space-y-4 rounded-3xl border border-line bg-white p-5 sm:p-6">
        <h2 className="font-display text-lg font-bold">Personal details</h2>
        <FormError message={s1?.error} />
        {s1?.ok && <p className="rounded-xl bg-ok/10 px-4 py-2.5 text-sm font-medium text-ok">{s1.message}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name" htmlFor="pf-first"><Input id="pf-first" name="firstname" defaultValue={p.firstname} required /></Field>
          <Field label="Last name" htmlFor="pf-last"><Input id="pf-last" name="lastname" defaultValue={p.lastname} /></Field>
          <Field label="Email" hint="Contact support to change your email."><Input value={p.email} disabled readOnly /></Field>
          <Field label="Mobile" htmlFor="pf-mob"><Input id="pf-mob" name="contact" type="tel" defaultValue={p.contact} /></Field>
          <Field label="Gender (optional)" htmlFor="pf-gender">
            <Select id="pf-gender" name="gender" defaultValue={["Male", "Female", "Other"].includes(p.gender) ? p.gender : ""}>
              <option value="">Prefer not to say</option>
              <option>Male</option>
              <option>Female</option>
              <option>Other</option>
            </Select>
          </Field>
        </div>
        <Field label="Default delivery address" htmlFor="pf-addr" hint="Used to prefill checkout.">
          <Textarea id="pf-addr" name="address" defaultValue={p.address} rows={3} />
        </Field>
        <Button type="submit" disabled={pend1}>{pend1 ? "Saving…" : "Save changes"}</Button>
      </form>

      <form action={a2} className="space-y-4 self-start rounded-3xl border border-line bg-white p-5 sm:p-6">
        <h2 className="font-display text-lg font-bold">Password</h2>
        {p.google && <p className="rounded-xl bg-brand-50 px-4 py-2.5 text-[13px] text-brand-700">This account is linked to Google sign-in.</p>}
        <FormError message={s2?.error} />
        {s2?.ok && <p className="rounded-xl bg-ok/10 px-4 py-2.5 text-sm font-medium text-ok">{s2.message}</p>}
        <Field label="Current password" htmlFor="pw-cur"><Input id="pw-cur" name="current" type="password" autoComplete="current-password" required /></Field>
        <Field label="New password" htmlFor="pw-new" hint="At least 8 characters."><Input id="pw-new" name="next" type="password" minLength={8} autoComplete="new-password" required /></Field>
        <Field label="Confirm new password" htmlFor="pw-conf"><Input id="pw-conf" name="confirm" type="password" minLength={8} autoComplete="new-password" required /></Field>
        <Button type="submit" variant="dark" disabled={pend2}>{pend2 ? "Updating…" : "Update password"}</Button>
      </form>
    </div>
  );
}
