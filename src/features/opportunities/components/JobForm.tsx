"use client";

import { Loader2, ShieldCheck, UserCheck } from "lucide-react";
import { Field, Input, Select, Textarea } from "@/components/ui/Form";
import { cn } from "@/lib/utils";
import type { JobRow } from "../core";
import { CATEGORIES, JOB_KINDS, KIND_LABEL, LOCATION_MODES, MODE_LABEL, PAY_PERIODS, PERIOD_LABEL, type ActionState } from "../types";
import { useAct } from "./useAct";

type Act = (p: ActionState, fd: FormData) => Promise<ActionState>;

export function JobForm({ job, action, variant, canSky, modeLocked, publishLabel }: { job?: Partial<JobRow> | null; action: Act; variant: "engine" | "admin"; canSky: boolean; modeLocked?: boolean; publishLabel: string }) {
  const [state, act, pending] = useAct(action);
  const v = job ?? {};
  const cats = CATEGORIES.filter(([k]) => k !== "talent-pool");
  return (
    <form action={act} className="space-y-6" noValidate={false}>
      {v.id ? <input type="hidden" name="id" value={v.id} /> : null}
      {state && !state.ok && <p role="alert" className="rounded-xl bg-sale/10 px-4 py-3 text-[14px] text-sale">{state.error}</p>}

      <section className="space-y-4 rounded-2xl border border-line bg-white p-5">
        <h2 className="font-display text-[17px] font-bold">The role</h2>
        <Field label="Job title" htmlFor="jf-title"><Input id="jf-title" name="title" required minLength={5} maxLength={120} defaultValue={v.title ?? ""} placeholder="Sales executive, Instagram content creator, Store assistant" /></Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Type" htmlFor="jf-kind"><Select id="jf-kind" name="kind" defaultValue={v.kind ?? "job"}>{JOB_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</Select></Field>
          <Field label="Category" htmlFor="jf-cat"><Select id="jf-cat" name="category" defaultValue={v.category && v.category !== "talent-pool" ? v.category : "sales"}>{cats.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
          <Field label="Openings" htmlFor="jf-open"><Input id="jf-open" name="openings" type="number" min={1} max={500} defaultValue={v.openings ?? 1} /></Field>
        </div>
        <Field label="One-line summary (shown in lists)" htmlFor="jf-sum"><Input id="jf-sum" name="summary" maxLength={300} defaultValue={v.summary ?? ""} /></Field>
        <Field label="What the person will do" hint="Plain text. Day-to-day work, who they work with, what success looks like." htmlFor="jf-desc"><Textarea id="jf-desc" name="description" rows={8} required minLength={60} maxLength={8000} defaultValue={v.description ?? ""} /></Field>
        <Field label="What you are looking for" htmlFor="jf-req"><Textarea id="jf-req" name="requirements" rows={4} maxLength={4000} defaultValue={v.requirements ?? ""} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Skills (comma separated)" htmlFor="jf-skills"><Input id="jf-skills" name="skills" maxLength={400} defaultValue={v.skills ?? ""} placeholder="Hindi, Excel, WhatsApp selling" /></Field>
          <Field label="Minimum experience (years)" htmlFor="jf-exp"><Input id="jf-exp" name="experience_min" type="number" min={0} max={30} defaultValue={v.experience_min ?? 0} /></Field>
        </div>
        <Field label="Perks and benefits (optional)" htmlFor="jf-perks"><Textarea id="jf-perks" name="perks" rows={3} maxLength={2000} defaultValue={v.perks ?? ""} /></Field>
      </section>

      <section className="space-y-4 rounded-2xl border border-line bg-white p-5">
        <h2 className="font-display text-[17px] font-bold">Where and pay</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Work mode" htmlFor="jf-mode"><Select id="jf-mode" name="location_mode" defaultValue={v.location_mode ?? "onsite"}>{LOCATION_MODES.map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}</Select></Field>
          <Field label="City" htmlFor="jf-city"><Input id="jf-city" name="city" maxLength={80} defaultValue={v.city ?? ""} /></Field>
          <Field label="State" htmlFor="jf-state"><Input id="jf-state" name="state" maxLength={80} defaultValue={v.state ?? ""} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Pay from (₹)" htmlFor="jf-min"><Input id="jf-min" name="pay_min" inputMode="numeric" defaultValue={v.pay_min ?? ""} /></Field>
          <Field label="Pay up to (₹)" htmlFor="jf-max"><Input id="jf-max" name="pay_max" inputMode="numeric" defaultValue={v.pay_max ?? ""} /></Field>
          <Field label="Counted" htmlFor="jf-per"><Select id="jf-per" name="pay_period" defaultValue={v.pay_period ?? "month"}>{PAY_PERIODS.map((p) => <option key={p} value={p}>{PERIOD_LABEL[p]}</option>)}</Select></Field>
        </div>
        <label className="flex items-center gap-2.5 text-[14px]"><input type="checkbox" name="show_pay" defaultChecked={v.show_pay !== 0} className="size-4 accent-brand" /> Show the pay on the public listing (postings with pay get far more applicants)</label>
        <Field label="Apply by (optional)" htmlFor="jf-by"><Input id="jf-by" name="apply_by" type="date" defaultValue={v.apply_by ?? ""} className="sm:max-w-56" /></Field>
      </section>

      {variant === "engine" && (
        <section className="space-y-3 rounded-2xl border border-line bg-white p-5">
          <h2 className="font-display text-[17px] font-bold">Who screens the applicants?</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={cn("flex cursor-pointer gap-3 rounded-2xl border p-4 has-[:checked]:border-brand has-[:checked]:bg-brand-50", !canSky && "opacity-60")}>
              <input type="radio" name="hire_mode" value="sky" defaultChecked={v.hire_mode === "sky"} disabled={!canSky || modeLocked} className="mt-1 accent-brand" />
              <span><span className="flex items-center gap-1.5 font-semibold"><ShieldCheck className="size-4 text-brand" /> Hire through Sky</span><span className="mt-1 block text-[13px] text-muted">Sky HR reads every application first, calls the good ones and sends you only the shortlist.{!canSky && " Available from the Ignite plan."}</span></span>
            </label>
            <label className="flex cursor-pointer gap-3 rounded-2xl border p-4 has-[:checked]:border-brand has-[:checked]:bg-brand-50">
              <input type="radio" name="hire_mode" value="direct" defaultChecked={v.hire_mode !== "sky"} disabled={modeLocked} className="mt-1 accent-brand" />
              <span><span className="flex items-center gap-1.5 font-semibold"><UserCheck className="size-4 text-brand" /> Direct</span><span className="mt-1 block text-[13px] text-muted">Every applicant lands in your pipeline immediately. You screen, interview and decide.</span></span>
            </label>
          </div>
          {modeLocked && <p className="text-[12.5px] text-muted">Applications already exist, so this choice is locked for this posting.</p>}
          {modeLocked && <input type="hidden" name="hire_mode" value={v.hire_mode ?? "direct"} />}
        </section>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button name="intent" value="publish" disabled={pending} className="inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-[15px] font-semibold text-white shadow-glow disabled:opacity-60">{pending && <Loader2 className="size-4 animate-spin" />} {publishLabel}</button>
        <button name="intent" value="draft" disabled={pending} className="inline-flex h-12 items-center rounded-full border border-line px-6 text-[15px] font-semibold hover:border-ink disabled:opacity-60">{v.status === "open" ? "Save changes" : "Save as draft"}</button>
      </div>
    </form>
  );
}
