"use client";

import { useActionState } from "react";
import { CheckCircle2 } from "lucide-react";
import { partnerLeadAction } from "../actions";
import { Button } from "@/components/ui/Button";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/Form";

export const INTEREST_OPTIONS = [
  ["seller", "Sell on Sky Brand"],
  ["distributor", "Become a distributor"],
  ["franchise", "Open a franchise"],
  ["white_label", "White label / OEM"],
  ["affiliate", "Affiliate partner"],
  ["investor", "Invest with us"],
  ["other", "Something else"],
] as const;

export function PartnerForm({ interest }: { interest?: string }) {
  const [state, action, pending] = useActionState(partnerLeadAction, undefined);
  if (state?.ok) {
    return (
      <div className="flex flex-col items-center rounded-3xl bg-ok/5 p-10 text-center ring-1 ring-ok/20">
        <CheckCircle2 className="size-12 text-ok" />
        <h3 className="mt-4 font-display text-2xl font-bold">We&apos;ve got your details.</h3>
        <p className="mt-2 max-w-sm text-sm text-muted">Our partnerships team calls back within one working day — usually the same afternoon.</p>
      </div>
    );
  }
  const f = state?.fields ?? {};
  return (
    <form action={action} className="space-y-4">
      <FormError message={state?.error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name" htmlFor="pl-name">
          <Input id="pl-name" name="name" required autoComplete="name" defaultValue={f.name} />
        </Field>
        <Field label="Company (optional)" htmlFor="pl-company">
          <Input id="pl-company" name="company" autoComplete="organization" defaultValue={f.company} />
        </Field>
        <Field label="Email" htmlFor="pl-email">
          <Input id="pl-email" name="email" type="email" required autoComplete="email" defaultValue={f.email} />
        </Field>
        <Field label="Phone" htmlFor="pl-phone">
          <Input id="pl-phone" name="phone" type="tel" autoComplete="tel" defaultValue={f.phone} placeholder="98xxxxxxxx" />
        </Field>
      </div>
      <Field label="I'm interested in" htmlFor="pl-interest">
        <Select id="pl-interest" name="interest" defaultValue={f.interest ?? interest ?? "seller"}>
          {INTEREST_OPTIONS.map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </Select>
      </Field>
      <Field label="Tell us a little more" htmlFor="pl-message" hint="City, category, volumes or anything that helps us call you prepared.">
        <Textarea id="pl-message" name="message" defaultValue={f.message} />
      </Field>
      <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={pending} arrow>
        {pending ? "Sending…" : "Request a call back"}
      </Button>
    </form>
  );
}
