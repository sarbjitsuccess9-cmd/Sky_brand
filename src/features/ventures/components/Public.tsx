"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Heart, Lock, Send, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/Form";
import { cn } from "@/lib/utils";
import { requestDetailsAction, savePicksAction, togglePickAction } from "../actions";
import { BUDGETS, STATUS_LABEL, TIMELINES } from "../lib";

/** Heart button: add or remove an idea from "my futures". Optimistic; the server keeps the list. */
export function PickButton({ slug, picked: initial, className, label }: { slug: string; picked: boolean; className?: string; label?: boolean }) {
  const [picked, setPicked] = useState(initial);
  const [pending, start] = useTransition();
  useEffect(() => setPicked(initial), [initial]);
  return (
    <button
      type="button"
      aria-pressed={picked}
      aria-label={picked ? "Remove from my futures" : "Add to my futures"}
      disabled={pending}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const next = !picked;
        setPicked(next);
        start(async () => {
          const r = await togglePickAction(slug, next);
          if (!r.ok) setPicked(!next);
        });
      }}
      className={cn("inline-flex items-center justify-center gap-1.5 rounded-full text-[13px] font-semibold transition active:scale-95", label ? "h-11 border px-5" : "size-9", picked ? "border-brand bg-brand text-white" : "border-line bg-white/90 text-ink hover:border-ink", className)}
    >
      <Heart className={cn("size-4", picked && "fill-current")} />
      {label && (picked ? "In my futures" : "Add to my futures")}
    </button>
  );
}

type Pickable = { slug: string; name: string; tagline: string | null; status: string; category_name: string | null };

/** "Which of these do you care about?" — tick any number, then land on a page made of just those. */
export function InterestPicker({ items, initial }: { items: Pickable[]; initial: string[] }) {
  const [sel, setSel] = useState<string[]>(initial);
  const toggle = (s: string) => setSel((c) => (c.includes(s) ? c.filter((x) => x !== s) : [...c, s]));
  return (
    <form action={savePicksAction}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((v) => {
          const on = sel.includes(v.slug);
          return (
            <label key={v.slug} className={cn("relative flex cursor-pointer gap-3 rounded-2xl border p-4 transition", on ? "border-brand bg-brand-50 ring-2 ring-brand/30" : "border-line bg-white hover:border-ink")}>
              <input type="checkbox" name="slug" value={v.slug} checked={on} onChange={() => toggle(v.slug)} className="sr-only" />
              <span className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border", on ? "border-brand bg-brand text-white" : "border-line")}>{on && <Check className="size-3.5" />}</span>
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold leading-snug">{v.name}</span>
                <span className="mt-0.5 block text-[13px] text-muted">{v.tagline}</span>
                <span className="mt-1.5 block text-[11px] font-semibold uppercase tracking-wider text-faint">{v.category_name} · {STATUS_LABEL[v.status]}</span>
              </span>
            </label>
          );
        })}
      </div>
      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 mt-5 flex items-center justify-between gap-3 rounded-2xl bg-night p-3 text-white shadow-lift sm:bottom-4 sm:p-4">
        <p className="text-[13.5px] sm:text-[14px]">{sel.length ? <><b>{sel.length}</b> chosen. We will build a page around them.</> : "Tick the ideas that make you curious."}</p>
        <Button type="submit" variant="light" size="md" arrow disabled={!sel.length}>Show me my futures</Button>
      </div>
    </form>
  );
}

/** Request details & pricing. Needs name + one way to reach you; nobody outside Sky sees it. */
export function RequestForm({ items, name, email }: { items: { slug: string; name: string }[]; name?: string; email?: string }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(requestDetailsAction, undefined);
  const [chosen, setChosen] = useState(items.map((i) => i.slug));
  useEffect(() => {
    if (state?.ok && state.token) router.push(`/future/request/${state.token}`);
  }, [state, router]);
  if (state?.ok)
    return (
      <div className="flex items-start gap-3 rounded-3xl bg-ok/10 p-6 text-ok">
        <Check className="mt-0.5 size-6 shrink-0" />
        <div><p className="font-semibold">Thank you. Request {state.code} is with our team.</p><p className="text-[14px]">Taking you to your status page…</p></div>
      </div>
    );
  return (
    <form action={action} className="space-y-4">
      <FormError message={state?.error} />
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <fieldset>
        <legend className="mb-2 text-[13px] font-semibold">Details for which ideas?</legend>
        <div className="flex flex-wrap gap-2">
          {items.map((i) => {
            const on = chosen.includes(i.slug);
            return (
              <label key={i.slug} className={cn("cursor-pointer rounded-full border px-3.5 py-1.5 text-[13px] font-medium", on ? "border-brand bg-brand-50 text-brand-700" : "border-line bg-white text-muted")}>
                <input type="checkbox" name="slug" value={i.slug} checked={on} onChange={() => setChosen((c) => (on ? c.filter((x) => x !== i.slug) : [...c, i.slug]))} className="sr-only" />
                {i.name}
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name" htmlFor="rq-name"><Input id="rq-name" name="name" defaultValue={name} required autoComplete="name" /></Field>
        <Field label="City" htmlFor="rq-city"><Input id="rq-city" name="city" placeholder="Pune" autoComplete="address-level2" /></Field>
        <Field label="Phone" htmlFor="rq-phone"><Input id="rq-phone" name="phone" type="tel" autoComplete="tel" /></Field>
        <Field label="E-mail" htmlFor="rq-email"><Input id="rq-email" name="email" type="email" defaultValue={email} autoComplete="email" /></Field>
        <Field label="What would you spend on a first step?" htmlFor="rq-budget">
          <Select id="rq-budget" name="budget" defaultValue="not_sure">{BUDGETS.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}</Select>
        </Field>
        <Field label="When would you like to start?" htmlFor="rq-time">
          <Select id="rq-time" name="timeline" defaultValue="exploring">{TIMELINES.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}</Select>
        </Field>
      </div>
      <Field label="Tell us about your plans (optional)" htmlFor="rq-msg"><Textarea id="rq-msg" name="message" rows={3} maxLength={1000} placeholder="What do you do today, and what would you like to change?" /></Field>
      <p className="flex items-start gap-2 text-[12.5px] text-muted"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-ok" /> Only the Sky team sees your phone and e-mail. If we pass your need to a specialist partner, they see your first name and the need - never your contact details.</p>
      <Button type="submit" size="lg" disabled={pending || !chosen.length}><Send className="size-4" /> {pending ? "Sending…" : "Request details & pricing"}</Button>
    </form>
  );
}

export function LockedPrice({ pending }: { pending?: boolean }) {
  return (
    <div className="flex items-center gap-2 rounded-xl bg-mist px-3 py-2 text-[13px] text-muted"><Lock className="size-4 shrink-0" />{pending ? "Price unlocks when our team approves your request." : "Price on request. Shown after our team approves your request."}</div>
  );
}

export function Spark({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex items-center gap-1.5"><Sparkles className="size-4" />{children}</span>;
}
