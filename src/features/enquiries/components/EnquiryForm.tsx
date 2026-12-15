"use client";

import { useActionState } from "react";
import { CheckCircle2, Send, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/Form";
import { submitEnquiryAction } from "../actions";
import { BUDGET_BANDS, URGENCIES } from "../anonymise";

/** "Tell us what you need" — drop it on any page (venture, product, professional profile) with a `refKey` like "venture:drone-delivery". */
export function EnquiryForm({ categories, category, refKey, name, email }: { categories: { cat_key: string; label: string }[]; category?: string; refKey?: string; name?: string; email?: string }) {
  const [state, action, pending] = useActionState(submitEnquiryAction, undefined);
  if (state?.ok)
    return (
      <div className="flex items-start gap-3 rounded-3xl bg-ok/10 p-6 text-ok">
        <CheckCircle2 className="mt-0.5 size-6 shrink-0" />
        <div>
          <p className="font-semibold">We&apos;re on it — your request number is {state.code}</p>
          <p className="text-[14px]">Verified professionals near you will see what you need (just your first name and the details below). Whoever picks it up will message you here. Your phone and e-mail are never shown to them.</p>
        </div>
      </div>
    );
  return (
    <form action={action} className="space-y-4">
      <FormError message={state?.error} />
      <input type="hidden" name="ref" value={refKey ?? ""} />
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <Field label="What do you need help with?" htmlFor="eq-cat">
        <Select id="eq-cat" name="category" defaultValue={category ?? categories[0]?.cat_key}>
          {categories.map((c) => <option key={c.cat_key} value={c.cat_key}>{c.label}</option>)}
        </Select>
      </Field>
      <Field label="Tell us in a few lines" htmlFor="eq-need"><Textarea id="eq-need" name="need" rows={4} required minLength={10} maxLength={1000} placeholder="e.g. I sell candles online and need a GST number before I start shipping to other states." /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="City" htmlFor="eq-city"><Input id="eq-city" name="city" placeholder="Pune" /></Field>
        <Field label="State" htmlFor="eq-state"><Input id="eq-state" name="state" placeholder="Maharashtra" /></Field>
        <Field label="Budget" htmlFor="eq-budget">
          <Select id="eq-budget" name="budget" defaultValue="not_sure">{BUDGET_BANDS.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}</Select>
        </Field>
        <Field label="How soon?" htmlFor="eq-urg">
          <Select id="eq-urg" name="urgency" defaultValue="this_month">{URGENCIES.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}</Select>
        </Field>
      </div>
      <div className="rounded-2xl bg-mist p-4">
        <p className="mb-3 flex items-center gap-2 text-[13px] font-semibold"><ShieldCheck className="size-4 text-ok" /> Only our team sees these. Professionals get your first name and the request above — nothing else.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Your name" htmlFor="eq-name"><Input id="eq-name" name="name" defaultValue={name} required /></Field>
          <Field label="Phone" htmlFor="eq-phone"><Input id="eq-phone" name="phone" type="tel" /></Field>
          <Field label="E-mail" htmlFor="eq-email"><Input id="eq-email" name="email" type="email" defaultValue={email} /></Field>
        </div>
      </div>
      <Button type="submit" size="lg" disabled={pending}><Send className="size-4" /> {pending ? "Sending…" : "Find me a professional"}</Button>
    </form>
  );
}
