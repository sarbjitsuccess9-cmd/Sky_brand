"use client";

import { useState } from "react";
import { CalendarClock, Send, Save } from "lucide-react";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { cn } from "@/lib/utils";
import { createBatchAction } from "../actions";
import type { Facets } from "../audience";
import { ASSIGN_MODES, CONTACT_POLICIES, type AssignMode, type ContactPolicy } from "../types";
import { LeadFields } from "./LeadFields";
import { Targeting, type SetOption } from "./Targeting";

const inp = "h-10 w-full rounded-xl border border-line bg-white px-3 text-[13px] outline-none placeholder:text-faint focus:border-brand focus:ring-4 focus:ring-brand/10";
function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white">
      <div className="flex items-start gap-3 border-b border-line px-4 py-3">
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand text-[12px] font-bold text-white">{n}</span>
        <div><h2 className="text-[14px] font-semibold">{title}</h2>{hint && <p className="text-[12.5px] text-muted">{hint}</p>}</div>
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}
const Check = ({ name, label, hint, defaultChecked }: { name: string; label: string; hint?: string; defaultChecked?: boolean }) => (
  <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line p-3 hover:border-ink/30">
    <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 size-4 accent-[var(--color-brand,#1d4ed8)]" />
    <span><span className="block text-[13px] font-semibold">{label}</span>{hint && <span className="block text-[12px] text-muted">{hint}</span>}</span>
  </label>
);

export function BatchComposer({ facets, categories, lastSet, saved }: { facets: Facets; categories: string[]; lastSet: SetOption | null; saved: SetOption[] }) {
  const [mode, setMode] = useState<AssignMode>("claim");
  const [policy, setPolicy] = useState<ContactPolicy>("on_claim");
  return (
    <ActionForm action={createBatchAction} className="space-y-4">
      <Step n={1} title="The leads" hint="Type one in, paste many, or upload a CSV. Members see the first name and the need — never the phone or e-mail until they claim.">
        <LeadFields categories={categories} showAssign={mode === "fixed"} />
      </Step>

      <Step n={2} title="Who gets them" hint="Filter by business category, type, plan, state or city — or reuse the last audience you sent to.">
        <Targeting facets={facets} lastSet={lastSet} saved={saved} />
      </Step>

      <Step n={3} title="How they are handed out">
        <div className="grid gap-2 md:grid-cols-3">
          {(Object.entries(ASSIGN_MODES) as [AssignMode, { label: string; hint: string }][]).map(([k, v]) => (
            <label key={k} className={cn("cursor-pointer rounded-2xl border p-3 transition", mode === k ? "border-brand bg-brand-50 ring-2 ring-brand/20" : "border-line hover:border-ink/30")}>
              <input type="radio" name="assign_mode" value={k} checked={mode === k} onChange={() => setMode(k)} className="sr-only" />
              <p className="text-[13.5px] font-semibold">{v.label}</p>
              <p className="text-[12px] text-muted">{v.hint}</p>
            </label>
          ))}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {mode === "claim" && (
            <label className="block"><span className="mb-1 block text-[12px] font-semibold">How many members can take one lead?</span><input name="max_claims" type="number" min={1} max={20} defaultValue={1} className={inp} /></label>
          )}
          {mode !== "claim" && (
            <label className="block"><span className="mb-1 block text-[12px] font-semibold">Hours to accept before it moves on</span><input name="accept_hours" type="number" min={1} max={336} defaultValue={24} className={inp} /></label>
          )}
          <label className="block"><span className="mb-1 block text-[12px] font-semibold">Lead stays open for (hours)</span><input name="expiry_hours" type="number" min={1} max={2160} defaultValue={72} className={inp} /></label>
        </div>
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          <Check name="respect_caps" defaultChecked label="Respect each member's daily limit" hint="Every plan has its own leads-per-day cap (Admin → Lead batches → Daily limits). Leftovers wait for tomorrow." />
          <Check name="track_crm" defaultChecked label="Mirror claimed leads into the Sky CRM" hint="Staff can see where each lead went in Leads." />
          <Check name="match_category" label="Only members in the lead's business category" hint="Needs a category on the lead." />
          <Check name="match_city" label="Only members in the lead's city / state" hint="Leads without a city are not limited." />
        </div>
      </Step>

      <Step n={4} title="Privacy">
        <div className="grid gap-2 md:grid-cols-2">
          {(Object.entries(CONTACT_POLICIES) as [ContactPolicy, { label: string; hint: string }][]).map(([k, v]) => (
            <label key={k} className={cn("cursor-pointer rounded-2xl border p-3 transition", policy === k ? "border-brand bg-brand-50 ring-2 ring-brand/20" : "border-line hover:border-ink/30")}>
              <input type="radio" name="contact_policy" value={k} checked={policy === k} onChange={() => setPolicy(k)} className="sr-only" />
              <p className="text-[13.5px] font-semibold">{v.label}</p>
              <p className="text-[12px] text-muted">{v.hint}</p>
            </label>
          ))}
        </div>
      </Step>

      <Step n={5} title="Name it and send">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className="mb-1 block text-[12px] font-semibold">Batch name</span><input name="title" required minLength={3} maxLength={150} className={inp} placeholder="Furniture leads · Pune · December" /></label>
          <label className="block"><span className="mb-1 block text-[12px] font-semibold">Internal note</span><input name="notes" maxLength={450} className={inp} placeholder="Where these came from" /></label>
          <label className="block"><span className="mb-1 block text-[12px] font-semibold">Or schedule for (server time)</span><input name="send_at" type="datetime-local" className={inp} /></label>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <SubmitButton name="intent" value="now" size="md"><Send className="size-4" /> Send now</SubmitButton>
          <SubmitButton name="intent" value="schedule" variant="dark" size="md"><CalendarClock className="size-4" /> Schedule</SubmitButton>
          <SubmitButton name="intent" value="draft" variant="outline" size="md"><Save className="size-4" /> Save as draft</SubmitButton>
        </div>
      </Step>
    </ActionForm>
  );
}
