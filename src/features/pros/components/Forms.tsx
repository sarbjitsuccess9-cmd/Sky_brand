"use client";

import { useState } from "react";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { Field, Input, Select, Textarea } from "@/components/ui/Form";
import { PayButton } from "@/features/payments/components/PayButton";
import {
  addServiceAction, addTaskAction, closeCaseAction, createQuoteAction, passEnquiryAction, pickEnquiryAction, releaseCaseAction, removeServiceAction, replyReviewAction, requestPayoutAction,
  saveAvailabilityAction, saveProfileAction, setQuoteStatusAction, suggestNextAction, toggleAcceptingAction, toggleTaskAction, updateCaseAction, uploadDeliverableAction, uploadKycAction,
} from "../actions";
import { KYC_KINDS, SERVICE_AREAS, WEEKDAYS, type Stage } from "../types";

type Cat = { cat_key: string; label: string };

export function ProfileForm({ pro, types, cats, canChangeType }: {
  pro: { name: string; mobile: string; business_name: string | null; registration_no: string | null; city: string | null; state: string | null; pincode: string | null; service_area: string; languages: string | null; experience_years: number; bio: string | null; services_text: string | null; categories: string; type_key: string; max_open: number };
  types: { type_key: string; label: string; registration_label: string }[]; cats: Cat[]; canChangeType: boolean;
}) {
  const [type, setType] = useState(pro.type_key);
  const chosen = new Set(pro.categories.split(",").filter(Boolean));
  return (
    <ActionForm action={saveProfileAction} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Your name" htmlFor="pf-name"><Input id="pf-name" name="name" required defaultValue={pro.name} /></Field>
        <Field label="Mobile (only Sky sees it)" htmlFor="pf-mobile"><Input id="pf-mobile" name="mobile" type="tel" required defaultValue={pro.mobile} /></Field>
        <Field label="You are a…" htmlFor="pf-type" hint={canChangeType ? undefined : "Locked once you're verified — ask support to change it."}>
          <Select id="pf-type" name="type_key" value={type} onChange={(e) => setType(e.target.value)} disabled={!canChangeType}>{types.map((t) => <option key={t.type_key} value={t.type_key}>{t.label}</option>)}</Select>
        </Field>
        <Field label="Firm or practice name" htmlFor="pf-biz"><Input id="pf-biz" name="business_name" defaultValue={pro.business_name ?? ""} /></Field>
        <Field label={types.find((t) => t.type_key === type)?.registration_label ?? "Registration number"} htmlFor="pf-reg"><Input id="pf-reg" name="registration_no" defaultValue={pro.registration_no ?? ""} /></Field>
        <Field label="Years of experience" htmlFor="pf-exp"><Input id="pf-exp" name="experience_years" type="number" min={0} max={70} defaultValue={pro.experience_years} /></Field>
        <Field label="City" htmlFor="pf-city"><Input id="pf-city" name="city" defaultValue={pro.city ?? ""} /></Field>
        <Field label="State" htmlFor="pf-state"><Input id="pf-state" name="state" defaultValue={pro.state ?? ""} /></Field>
        <Field label="Pincode" htmlFor="pf-pin"><Input id="pf-pin" name="pincode" inputMode="numeric" maxLength={6} defaultValue={pro.pincode ?? ""} /></Field>
        <Field label="Where you take clients" htmlFor="pf-area">
          <Select id="pf-area" name="service_area" defaultValue={pro.service_area}>{SERVICE_AREAS.map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}</Select>
        </Field>
        <Field label="Languages" htmlFor="pf-lang" hint="Comma separated"><Input id="pf-lang" name="languages" defaultValue={pro.languages ?? ""} placeholder="English, Hindi, Marathi" /></Field>
        <Field label="Most open cases at once" htmlFor="pf-max"><Input id="pf-max" name="max_open" type="number" min={1} max={200} defaultValue={pro.max_open} /></Field>
      </div>
      <Field label="About you" htmlFor="pf-bio" hint="Shown on your profile card. Phone numbers and e-mails are removed automatically."><Textarea id="pf-bio" name="bio" defaultValue={pro.bio ?? ""} maxLength={1200} /></Field>
      <Field label="What you help with" htmlFor="pf-svc"><Textarea id="pf-svc" name="services_text" defaultValue={pro.services_text ?? ""} maxLength={1200} className="min-h-20" /></Field>
      <fieldset>
        <legend className="mb-1.5 text-[13px] font-medium">Enquiries you want to see</legend>
        <p className="mb-2 text-[12.5px] text-faint">Tick none to see every kind your profession can take.</p>
        <div className="flex flex-wrap gap-2">
          {cats.map((c) => (
            <label key={c.cat_key} className="flex cursor-pointer items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-[13px] has-[:checked]:border-brand has-[:checked]:bg-brand-50">
              <input type="checkbox" name="categories" value={c.cat_key} defaultChecked={chosen.has(c.cat_key)} className="accent-brand" /> {c.label}
            </label>
          ))}
        </div>
      </fieldset>
      <SubmitButton>Save my profile</SubmitButton>
    </ActionForm>
  );
}

export function AcceptingToggle({ accepting }: { accepting: boolean }) {
  return (
    <ActionForm action={toggleAcceptingAction}>
      <input type="hidden" name="accepting" value={accepting ? "0" : "1"} />
      <SubmitButton variant={accepting ? "outline" : "primary"} size="sm">{accepting ? "Pause new enquiries" : "Take new enquiries again"}</SubmitButton>
    </ActionForm>
  );
}

export function AvailabilityForm({ rows }: { rows: { weekday: number; is_on: number; start_time: string; end_time: string }[] }) {
  const by = new Map(rows.map((r) => [r.weekday, r]));
  return (
    <ActionForm action={saveAvailabilityAction} className="space-y-2">
      {WEEKDAYS.map((d, i) => {
        const r = by.get(i);
        return (
          <div key={d} className="flex flex-wrap items-center gap-2 text-[13.5px]">
            <label className="flex w-28 items-center gap-2"><input type="checkbox" name={`on_${i}`} defaultChecked={r ? r.is_on === 1 : i > 0 && i < 6} className="accent-brand" /> {d.slice(0, 3)}</label>
            <input type="time" name={`from_${i}`} defaultValue={(r?.start_time ?? "10:00").slice(0, 5)} className="h-9 rounded-lg border border-line bg-white px-2" aria-label={`${d} from`} />
            <span className="text-faint">to</span>
            <input type="time" name={`to_${i}`} defaultValue={(r?.end_time ?? "18:00").slice(0, 5)} className="h-9 rounded-lg border border-line bg-white px-2" aria-label={`${d} to`} />
          </div>
        );
      })}
      <SubmitButton size="sm" className="mt-2">Save hours</SubmitButton>
    </ActionForm>
  );
}

export function ServiceForm({ cats }: { cats: Cat[] }) {
  return (
    <ActionForm action={addServiceAction} resetOnSuccess className="grid gap-3 sm:grid-cols-2">
      <Field label="Service" htmlFor="sv-title"><Input id="sv-title" name="title" required placeholder="GST registration" /></Field>
      <Field label="Kind of enquiry" htmlFor="sv-cat"><Select id="sv-cat" name="cat_key"><option value="">Any</option>{cats.map((c) => <option key={c.cat_key} value={c.cat_key}>{c.label}</option>)}</Select></Field>
      <Field label="Price from (₹)" htmlFor="sv-from"><Input id="sv-from" name="price_from" type="number" min={0} required /></Field>
      <Field label="Price up to (₹)" htmlFor="sv-to"><Input id="sv-to" name="price_to" type="number" min={0} required /></Field>
      <div className="sm:col-span-2"><Field label="One line about it" htmlFor="sv-desc"><Input id="sv-desc" name="description" maxLength={300} /></Field></div>
      <div><SubmitButton size="sm">Add to my card</SubmitButton></div>
    </ActionForm>
  );
}
export function RemoveService({ id }: { id: number }) {
  return <ActionForm action={removeServiceAction}><input type="hidden" name="id" value={id} /><ConfirmButton>Remove</ConfirmButton></ActionForm>;
}

export function KycForm() {
  return (
    <ActionForm action={uploadKycAction} resetOnSuccess className="grid gap-3 sm:grid-cols-2">
      <Field label="What is it?" htmlFor="kc-kind"><Select id="kc-kind" name="kind">{KYC_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}</Select></Field>
      <Field label="Number (optional)" htmlFor="kc-num" hint="Stored encrypted. Staff only ever see the last 4."><Input id="kc-num" name="number" autoComplete="off" /></Field>
      <div className="sm:col-span-2"><Field label="Photo or PDF" htmlFor="kc-file" hint="Up to 15 MB. Kept private — only Sky's verification team can open it."><input id="kc-file" name="file" type="file" accept="application/pdf,image/*" className="block w-full text-[13.5px] file:mr-3 file:rounded-full file:border-0 file:bg-ink file:px-4 file:py-2 file:text-[13px] file:font-semibold file:text-white" /></Field></div>
      <div><SubmitButton size="sm">Send for review</SubmitButton></div>
    </ActionForm>
  );
}

export function PickButtons({ enquiryId, credits }: { enquiryId: number; credits: number }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ActionForm action={pickEnquiryAction}>
        <input type="hidden" name="enquiry_id" value={enquiryId} />
        <SubmitButton>Pick this enquiry · {credits} credit{credits > 1 ? "s" : ""}</SubmitButton>
      </ActionForm>
      <ActionForm action={passEnquiryAction}>
        <input type="hidden" name="enquiry_id" value={enquiryId} />
        <SubmitButton variant="ghost">Not for me</SubmitButton>
      </ActionForm>
    </div>
  );
}

export function CaseEditor({ c, stages }: { c: { id: number; stage: string; due_at: string | null; notes: string | null }; stages: Stage[] }) {
  return (
    <ActionForm action={updateCaseAction} className="space-y-3">
      <input type="hidden" name="case_id" value={c.id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Stage" htmlFor="ce-stage"><Select id="ce-stage" name="stage" defaultValue={c.stage}>{stages.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</Select></Field>
        <Field label="Due on" htmlFor="ce-due"><Input id="ce-due" name="due_at" type="date" defaultValue={c.due_at?.slice(0, 10) ?? ""} /></Field>
      </div>
      <Field label="Private notes" htmlFor="ce-notes" hint="Only you see these."><Textarea id="ce-notes" name="notes" defaultValue={c.notes ?? ""} maxLength={3000} /></Field>
      <SubmitButton size="sm">Save</SubmitButton>
    </ActionForm>
  );
}
export function CloseCase({ id }: { id: number }) {
  return (
    <ActionForm action={closeCaseAction} className="flex flex-wrap gap-2">
      <input type="hidden" name="case_id" value={id} />
      <SubmitButton name="outcome" value="won" variant="ok" size="sm">Mark as won</SubmitButton>
      <SubmitButton name="outcome" value="closed" variant="outline" size="sm">Close without a sale</SubmitButton>
    </ActionForm>
  );
}
export function ReleaseCase({ id }: { id: number }) {
  return (
    <ActionForm action={releaseCaseAction} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="case_id" value={id} />
      <div className="min-w-0 flex-1"><Field label="Hand this back to Sky" htmlFor="rl-reason"><Input id="rl-reason" name="reason" required minLength={5} placeholder="Why can't you take it?" /></Field></div>
      <ConfirmButton confirmLabel="Yes, hand it back">Hand back</ConfirmButton>
    </ActionForm>
  );
}

export function TaskRow({ id, label, done }: { id: number; label: string; done: boolean }) {
  return (
    <ActionForm action={toggleTaskAction}>
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="flex w-full items-start gap-3 rounded-xl px-1 py-1.5 text-left hover:bg-mist/60">
        <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${done ? "bg-ok text-white" : "border border-line bg-white"}`}>{done ? "✓" : ""}</span>
        <span className={`text-[14px] ${done ? "text-faint line-through" : "text-ink"}`}>{label}</span>
      </button>
    </ActionForm>
  );
}
export function AddTask({ caseId }: { caseId: number }) {
  return (
    <ActionForm action={addTaskAction} resetOnSuccess className="mt-2 flex gap-2">
      <input type="hidden" name="case_id" value={caseId} />
      <Input name="label" placeholder="Add a step" aria-label="New step" className="h-10" />
      <SubmitButton size="sm" variant="outline">Add</SubmitButton>
    </ActionForm>
  );
}

export function DeliverableForm({ caseId }: { caseId: number }) {
  return (
    <ActionForm action={uploadDeliverableAction} resetOnSuccess className="space-y-3">
      <input type="hidden" name="case_id" value={caseId} />
      <Field label="What is it?" htmlFor="dl-title"><Input id="dl-title" name="title" placeholder="GST certificate" /></Field>
      <input name="file" type="file" required aria-label="File" className="block w-full text-[13.5px] file:mr-3 file:rounded-full file:border-0 file:bg-ink file:px-4 file:py-2 file:text-[13px] file:font-semibold file:text-white" />
      <SubmitButton size="sm">Share with the client</SubmitButton>
    </ActionForm>
  );
}

export function QuoteForm({ caseId, defaultTitle }: { caseId: number; defaultTitle: string }) {
  return (
    <ActionForm action={createQuoteAction} resetOnSuccess className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="case_id" value={caseId} />
      <div className="sm:col-span-2"><Field label="What the fee covers" htmlFor="qt-title"><Input id="qt-title" name="title" defaultValue={defaultTitle} /></Field></div>
      <Field label="Fee (₹, before GST)" htmlFor="qt-amt"><Input id="qt-amt" name="amount" type="number" min={1} required /></Field>
      <Field label="GST %" htmlFor="qt-gst"><Select id="qt-gst" name="gst_percent" defaultValue="18">{[0, 5, 12, 18, 28].map((g) => <option key={g} value={g}>{g}%</option>)}</Select></Field>
      <div className="sm:col-span-2"><Field label="Note for the client" htmlFor="qt-note"><Input id="qt-note" name="note" maxLength={500} /></Field></div>
      <div><SubmitButton size="sm">Create quote</SubmitButton></div>
    </ActionForm>
  );
}
export function QuoteStatusButtons({ id, status }: { id: number; status: string }) {
  if (["paid", "declined"].includes(status)) return null;
  return (
    <ActionForm action={setQuoteStatusAction} className="flex flex-wrap gap-1.5">
      <input type="hidden" name="id" value={id} />
      {status === "sent" && <SubmitButton name="status" value="accepted" size="xs" variant="ok">Client accepted</SubmitButton>}
      {status === "sent" && <SubmitButton name="status" value="declined" size="xs" variant="ghost">Declined</SubmitButton>}
      {status === "accepted" && <SubmitButton name="status" value="invoiced" size="xs" variant="outline">Mark invoiced</SubmitButton>}
    </ActionForm>
  );
}

export function SuggestForm({ caseId, options, cats }: { caseId: number; options: { to_type: string; label: string }[]; cats: Cat[] }) {
  return (
    <ActionForm action={suggestNextAction} resetOnSuccess className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="case_id" value={caseId} />
      <Field label="Suggest a…" htmlFor="sg-type"><Select id="sg-type" name="to_type">{options.map((o) => <option key={o.to_type} value={o.to_type}>{o.label}</option>)}</Select></Field>
      <Field label="For" htmlFor="sg-cat"><Select id="sg-cat" name="category"><option value="">Not sure</option>{cats.map((c) => <option key={c.cat_key} value={c.cat_key}>{c.label}</option>)}</Select></Field>
      <div className="sm:col-span-2"><Field label="Why" htmlFor="sg-note"><Input id="sg-note" name="note" maxLength={300} placeholder="Needs a trademark after registration" /></Field></div>
      <div><SubmitButton size="sm" variant="outline">Send suggestion</SubmitButton></div>
    </ActionForm>
  );
}

export function ReplyForm({ id }: { id: number }) {
  return (
    <ActionForm action={replyReviewAction} className="mt-2 flex gap-2">
      <input type="hidden" name="id" value={id} />
      <Input name="reply" placeholder="Thank them or explain" maxLength={600} aria-label="Reply" />
      <SubmitButton size="sm" variant="outline">Reply</SubmitButton>
    </ActionForm>
  );
}

export function PayoutForm({ available, min }: { available: number; min: number }) {
  return (
    <ActionForm action={requestPayoutAction} resetOnSuccess className="grid gap-3 sm:grid-cols-2">
      <Field label={`Amount (₹, up to ${Math.floor(available).toLocaleString("en-IN")})`} htmlFor="po-amt" hint={`Smallest payout ₹${min.toLocaleString("en-IN")}`}><Input id="po-amt" name="amount" type="number" min={min} max={available} step="0.01" required /></Field>
      <Field label="UPI ID or bank account" htmlFor="po-dest" hint="Stored encrypted."><Input id="po-dest" name="destination" required autoComplete="off" placeholder="name@upi" /></Field>
      <div><SubmitButton size="sm" disabled={available < min}>Request payout</SubmitButton></div>
    </ActionForm>
  );
}

export function BuyPlan({ planKey, label, price, current }: { planKey: string; label: string; price: number; current: boolean }) {
  return (
    <PayButton
      input={{ purpose: "pro_plan", refId: planKey, amount: price, description: `Partner plan ${label}` }}
      label={current ? "Renew" : `Choose ${label}`}
      variant={current ? "outline" : "primary"}
      className="w-full"
    />
  );
}
export function BuyCredits({ packKey, label, price }: { packKey: string; label: string; price: number }) {
  return <PayButton input={{ purpose: "pro_credits", refId: packKey, amount: price, description: label }} label="Buy" variant="outline" size="sm" />;
}
