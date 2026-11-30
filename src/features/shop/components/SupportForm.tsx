"use client";

import { useActionState } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { supportContactAction } from "../actions";
import { Button } from "@/components/ui/Button";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/Form";

export function SupportForm({ order, name, email }: { order?: string; name?: string; email?: string }) {
  const [state, action, pending] = useActionState(supportContactAction, undefined);
  if (state?.ok)
    return (
      <div className="flex items-start gap-3 rounded-3xl bg-ok/10 p-6 text-ok">
        <CheckCircle2 className="mt-0.5 size-6 shrink-0" />
        <div>
          <p className="font-semibold">Message received</p>
          <p className="text-[14px]">{state.message}</p>
        </div>
      </div>
    );
  return (
    <form action={action} className="space-y-4">
      <FormError message={state?.error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name" htmlFor="sp-name"><Input id="sp-name" name="name" defaultValue={name} required /></Field>
        <Field label="Email" htmlFor="sp-email"><Input id="sp-email" name="email" type="email" defaultValue={email} required /></Field>
        <Field label="Phone (optional)" htmlFor="sp-phone"><Input id="sp-phone" name="phone" type="tel" /></Field>
        <Field label="Order number (optional)" htmlFor="sp-order"><Input id="sp-order" name="order" defaultValue={order} placeholder="SKY-…" className="font-mono uppercase" /></Field>
      </div>
      <Field label="What's it about?" htmlFor="sp-topic">
        <Select id="sp-topic" name="topic" defaultValue="Order & delivery">
          {["Order & delivery", "Returns & refunds", "Payments", "Product question", "Business Engine / selling", "Something else"].map((t) => <option key={t}>{t}</option>)}
        </Select>
      </Field>
      <Field label="How can we help?" htmlFor="sp-msg"><Textarea id="sp-msg" name="message" rows={5} required minLength={10} placeholder="Tell us what happened and what you'd like us to do." /></Field>
      <Button type="submit" size="lg" disabled={pending}><Send className="size-4" /> {pending ? "Sending…" : "Send message"}</Button>
    </form>
  );
}
