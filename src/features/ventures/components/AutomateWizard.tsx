"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Send, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/Form";
import { cn } from "@/lib/utils";
import { submitBriefAction } from "../actions";
import { GROUP_LABEL, TIER_LABEL, parseAutoOptions, scoreAutomation, showIf, type AnswerMap, type AutoQuestion } from "../lib";

const ORDER = ["processes", "pain", "volume", "systems", "goal"];
const HELP: Record<string, string> = { processes: "Think about a normal week.", pain: "Be honest - this is what we design around.", volume: "Rough numbers are fine.", systems: "No judgement. Paper is a fine place to start.", goal: "What would a good result look like?" };

export function AutomateWizard({ questions, sectors, types, name, email }: { questions: AutoQuestion[]; sectors: { slug: string; name: string }[]; types: { slug: string; name: string; sector: string }[]; name?: string; email?: string }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(submitBriefAction, undefined);
  const [step, setStep] = useState(0);
  const [business, setBusiness] = useState("");
  const [sector, setSector] = useState("");
  const [bType, setBType] = useState("");
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [err, setErr] = useState("");

  const mine = useMemo(() => questions.filter((q) => q.sector === "" || q.sector === sector), [questions, sector]);
  const groups = useMemo(() => ORDER.map((g) => ({ g, qs: mine.filter((q) => q.grp === g && showIf(q.show_if, answers)) })).filter((x) => x.qs.length), [mine, answers]);
  const total = groups.length + 2; // basics + groups + contact
  const last = step === total - 1;
  const preview = useMemo(() => scoreAutomation(mine.filter((q) => showIf(q.show_if, answers)), answers), [mine, answers]);

  useEffect(() => {
    if (state?.ok && state.token) router.push(`/automate-my-business/brief/${state.token}`);
  }, [state, router]);

  const set = (k: string, v: string | string[]) => setAnswers((a) => ({ ...a, [k]: v }));
  const next = () => {
    if (step === 0 && (!business.trim() || !sector)) return setErr("Tell us the business name and what kind of business it is.");
    setErr("");
    setStep((s) => Math.min(total - 1, s + 1));
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <form action={action} className="space-y-6" onKeyDown={(e) => { if (e.key === "Enter" && !last && (e.target as HTMLElement).tagName === "INPUT") { e.preventDefault(); next(); } }}>
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <input type="hidden" name="answers" value={JSON.stringify(answers)} />
      <input type="hidden" name="sector" value={sector} />
      <input type="hidden" name="business_type" value={bType} />
      <input type="hidden" name="business_name" value={business} />

      <div aria-label={`Step ${step + 1} of ${total}`} className="flex items-center gap-1.5">
        {Array.from({ length: total }).map((_, i) => <span key={i} className={cn("h-1.5 flex-1 rounded-full", i <= step ? "bg-brand" : "bg-line")} />)}
      </div>

      {step === 0 && (
        <div className="space-y-4">
          <h2 className="font-display text-2xl font-bold tracking-tight">First, who are we talking about?</h2>
          <Field label="Business name" htmlFor="am-biz"><Input id="am-biz" value={business} onChange={(e) => setBusiness(e.target.value)} autoComplete="organization" required /></Field>
          <Field label="What kind of business is it?" htmlFor="am-sector">
            <Select id="am-sector" value={sector} onChange={(e) => { setSector(e.target.value); setBType(""); }}>
              <option value="">Choose one…</option>
              {sectors.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
            </Select>
          </Field>
          {sector && (
            <Field label="Closest match (optional)" htmlFor="am-type">
              <Select id="am-type" value={bType} onChange={(e) => setBType(e.target.value)}>
                <option value="">Not listed / not sure</option>
                {types.filter((t) => t.sector === sector).map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
              </Select>
            </Field>
          )}
        </div>
      )}

      {groups.map(({ g, qs }, i) =>
        step === i + 1 ? (
          <div key={g} className="space-y-6">
            <div><p className="eyebrow text-brand">{GROUP_LABEL[g]}</p><p className="mt-1 text-[14px] text-muted">{HELP[g]}</p></div>
            {qs.map((q) => {
              const opts = parseAutoOptions(q.options);
              const v = answers[q.q_key];
              return (
                <fieldset key={q.q_key} className="space-y-2">
                  <legend className="font-display text-[19px] font-bold leading-snug tracking-tight">{q.label}</legend>
                  {q.help && <p className="text-[13px] text-muted">{q.help}</p>}
                  {(q.type === "choice" || q.type === "multi") && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {opts.map((o) => {
                        const on = Array.isArray(v) ? v.includes(o.v) : v === o.v;
                        return (
                          <label key={o.v} className={cn("flex cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 text-[14.5px] transition", on ? "border-brand bg-brand-50 ring-2 ring-brand/25" : "border-line bg-white hover:border-ink")}>
                            <input type={q.type === "multi" ? "checkbox" : "radio"} name={`q_${q.q_key}`} checked={on} className="sr-only"
                              onChange={() => (q.type === "multi" ? set(q.q_key, on ? (v as string[]).filter((x) => x !== o.v) : [...((v as string[]) ?? []), o.v]) : set(q.q_key, o.v))} />
                            <span className={cn("grid size-5 shrink-0 place-items-center border", q.type === "multi" ? "rounded-md" : "rounded-full", on ? "border-brand bg-brand text-white" : "border-line")}>{on && <Check className="size-3" />}</span>
                            {o.l}
                          </label>
                        );
                      })}
                    </div>
                  )}
                  {q.type === "textarea" && <Textarea rows={3} value={(v as string) ?? ""} onChange={(e) => set(q.q_key, e.target.value)} maxLength={1500} />}
                  {(q.type === "text" || q.type === "number") && <Input type={q.type === "number" ? "number" : "text"} value={(v as string) ?? ""} onChange={(e) => set(q.q_key, e.target.value)} />}
                </fieldset>
              );
            })}
          </div>
        ) : null,
      )}

      {last && (
        <div className="space-y-4">
          <h2 className="font-display text-2xl font-bold tracking-tight">Last step: where do we send your brief?</h2>
          <div className="rounded-2xl bg-brand-50 p-4 text-[14px]">
            <p className="font-semibold">What we understood so far: <span className="text-brand-700">{TIER_LABEL[preview.tier]}</span></p>
            <p className="mt-1 text-muted">A specialist reviews the full brief; this is only a first reading and not a promise of results.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Your name" htmlFor="am-name"><Input id="am-name" name="contact_name" defaultValue={name} required autoComplete="name" /></Field>
            <Field label="City" htmlFor="am-city"><Input id="am-city" name="city" autoComplete="address-level2" /></Field>
            <Field label="Phone" htmlFor="am-phone"><Input id="am-phone" name="phone" type="tel" autoComplete="tel" /></Field>
            <Field label="E-mail" htmlFor="am-email"><Input id="am-email" name="email" type="email" defaultValue={email} autoComplete="email" /></Field>
          </div>
          <input type="hidden" name="state" value="" />
          <p className="flex items-start gap-2 text-[12.5px] text-muted"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-ok" /> Only the Sky team sees your phone and e-mail. A partner we involve sees your first name and the need - never your contact details.</p>
        </div>
      )}

      <FormError message={err || state?.error} />
      <div className="flex items-center justify-between gap-3">
        <Button type="button" variant="outline" onClick={() => setStep((s) => Math.max(0, s - 1))} className={cn(step === 0 && "invisible")}><ArrowLeft className="size-4" /> Back</Button>
        {last ? <Button type="submit" size="lg" disabled={pending}><Send className="size-4" /> {pending ? "Sending…" : "Get my automation brief"}</Button> : <Button type="button" size="lg" onClick={next}>Next <ArrowRight className="size-4" /></Button>}
      </div>
    </form>
  );
}
