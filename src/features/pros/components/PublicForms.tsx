"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/Form";
import { askProAction, complainAboutProAction, reviewProAction } from "../publicActions";
import { BUDGET_LABEL, URGENCY_LABEL } from "../types";

export function AskForm({ code, cats, signedIn, defaultCity, defaultState }: { code?: string; cats: { cat_key: string; label: string }[]; signedIn: boolean; defaultCity?: string; defaultState?: string }) {
  const [s, action, pending] = useActionState(askProAction, undefined);
  if (s?.ok) return <p className="rounded-2xl bg-ok/10 px-4 py-4 text-[14.5px] font-medium text-ok">{s.message}</p>;
  return (
    <form action={action} className="space-y-3">
      {code && <input type="hidden" name="code" value={code} />}
      <FormError message={s?.error} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Your first name" htmlFor="ask-name"><Input id="ask-name" name="name" required autoComplete="given-name" /></Field>
        <Field label="What do you need help with?" htmlFor="ask-cat"><Select id="ask-cat" name="category" required defaultValue="">{[<option key="" value="" disabled>Choose…</option>, ...cats.map((c) => <option key={c.cat_key} value={c.cat_key}>{c.label}</option>)]}</Select></Field>
      </div>
      <Field label="Tell us a little" htmlFor="ask-need" hint="No phone numbers or e-mails here — they're removed. The professional only sees your first name until they pick this up."><Textarea id="ask-need" name="need" required minLength={15} maxLength={1500} placeholder="I run a small bakery and need to register for GST before I start selling online." /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="City" htmlFor="ask-city"><Input id="ask-city" name="city" defaultValue={defaultCity} /></Field>
        <Field label="State" htmlFor="ask-state"><Input id="ask-state" name="state" defaultValue={defaultState} /></Field>
        <Field label="Budget" htmlFor="ask-budget"><Select id="ask-budget" name="budget" defaultValue=""><option value="">Not sure yet</option>{Object.entries(BUDGET_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
        <Field label="How soon?" htmlFor="ask-urg"><Select id="ask-urg" name="urgency" defaultValue=""><option value="">Flexible</option>{Object.entries(URGENCY_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
      </div>
      {!signedIn && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Your mobile" htmlFor="ask-phone" hint="Only Sky sees it — never the professional."><Input id="ask-phone" name="phone" type="tel" autoComplete="tel" /></Field>
          <Field label="Or e-mail" htmlFor="ask-email"><Input id="ask-email" name="email" type="email" autoComplete="email" /></Field>
        </div>
      )}
      <Button type="submit" disabled={pending} arrow>{pending ? "Sending…" : code ? "Send my enquiry" : "Find me a professional"}</Button>
    </form>
  );
}

export function ReviewForm({ caseId }: { caseId: number }) {
  const [s, action, pending] = useActionState(reviewProAction, undefined);
  if (s?.ok) return <p className="rounded-xl bg-ok/10 px-3 py-3 text-[14px] font-medium text-ok">{s.message}</p>;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="case_id" value={caseId} />
      <FormError message={s?.error} />
      <Field label="Your rating" htmlFor={`rv-${caseId}`}><Select id={`rv-${caseId}`} name="rating" defaultValue="5">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)} ({n})</option>)}</Select></Field>
      <Field label="How did it go?" htmlFor={`rb-${caseId}`}><Textarea id={`rb-${caseId}`} name="body" maxLength={1000} className="min-h-20" /></Field>
      <Button type="submit" size="sm" disabled={pending}>{pending ? "Posting…" : "Post my review"}</Button>
    </form>
  );
}

export function ComplaintForm({ caseId }: { caseId: number }) {
  const [s, action, pending] = useActionState(complainAboutProAction, undefined);
  if (s?.ok) return <p className="rounded-xl bg-ok/10 px-3 py-3 text-[14px] font-medium text-ok">{s.message}</p>;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="case_id" value={caseId} />
      <FormError message={s?.error} />
      <Textarea name="body" required minLength={15} maxLength={1500} className="min-h-20" aria-label="What went wrong" placeholder="What went wrong?" />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>{pending ? "Sending…" : "Report a problem"}</Button>
    </form>
  );
}
