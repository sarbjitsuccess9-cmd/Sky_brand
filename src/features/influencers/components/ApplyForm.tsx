"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { Plus, ShieldCheck } from "lucide-react";
import { applyAction } from "../actions";
import { DISCLOSURE, LANGUAGES, MAX_SAMPLES, NICHES } from "../config";
import { ActionForm, SubmitButton, fieldCls } from "./ActionForm";
import { ChannelsEditor, ChipPicker, Lbl, RateInputs } from "./Fields";

const Section = ({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) => (
  <motion.section initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-40px" }} transition={{ duration: 0.4 }} className="rounded-3xl border border-line bg-white p-5 sm:p-7">
    <div className="mb-4 flex items-start gap-3">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink font-display text-[13px] font-bold text-white">{n}</span>
      <div>
        <h2 className="font-display text-[19px] font-bold tracking-tight">{title}</h2>
        {hint && <p className="text-[13.5px] text-muted">{hint}</p>}
      </div>
    </div>
    {children}
  </motion.section>
);

export function ApplyForm({ account }: { account: { name: string; email: string } | null }) {
  const [samples, setSamples] = useState(1);
  return (
    <ActionForm action={applyAction} encType="multipart/form-data" className="space-y-4 pb-44 sm:pb-8">
      {account ? (
        <div className="flex items-center gap-3 rounded-2xl bg-brand/5 px-4 py-3 text-[14px]">
          <ShieldCheck className="size-5 text-brand" /> Applying as <b>{account.name}</b> <span className="text-muted">· {account.email}</span>
        </div>
      ) : (
        <Section n={1} title="Your account" hint="We'll create a free Sky account so you can track your application. Already have one? Sign in first.">
          <div className="grid gap-3 sm:grid-cols-2">
            <label><Lbl>Full name</Lbl><input name="account_name" required autoComplete="name" className={`${fieldCls} h-12`} /></label>
            <label><Lbl>Mobile number</Lbl><input name="mobile" required inputMode="tel" autoComplete="tel" className={`${fieldCls} h-12`} /></label>
            <label><Lbl>Email</Lbl><input name="email" type="email" required autoComplete="email" className={`${fieldCls} h-12`} /></label>
            <label><Lbl hint="8+ characters">Password</Lbl><input name="password" type="password" required minLength={8} autoComplete="new-password" className={`${fieldCls} h-12`} /></label>
          </div>
          <p className="mt-3 text-[13px] text-muted">Have an account? <Link href="/login?next=/influencers/apply" className="font-semibold text-brand">Sign in</Link> to apply with it.</p>
        </Section>
      )}

      <Section n={account ? 1 : 2} title="About you" hint="This is what brands see in the directory. Your phone and email are never shown.">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="sm:col-span-2"><Lbl>Creator name</Lbl><input name="display_name" required defaultValue={account?.name} placeholder="The name your audience knows you by" className={`${fieldCls} h-12`} /></label>
          <label className="sm:col-span-2"><Lbl hint="one line">Headline</Lbl><input name="headline" maxLength={160} placeholder="Everyday Indian fashion, thrifted + handloom" className={`${fieldCls} h-12`} /></label>
          <label className="sm:col-span-2"><Lbl>About your content</Lbl><textarea name="bio" rows={3} maxLength={1500} placeholder="What do you make, who watches, and what kind of brands do you like to work with?" className={`${fieldCls} py-3`} /></label>
          <label><Lbl>City</Lbl><input name="city" required className={`${fieldCls} h-12`} /></label>
          <label><Lbl>State</Lbl><input name="state" required className={`${fieldCls} h-12`} /></label>
          {account && <label className="sm:col-span-2"><Lbl hint="kept private, used only by Sky's team">Mobile number</Lbl><input name="mobile" inputMode="tel" className={`${fieldCls} h-12`} /></label>}
        </div>
      </Section>

      <Section n={account ? 2 : 3} title="Your channels" hint="Add every platform you post on, with the public profile link so we can check it.">
        <ChannelsEditor />
      </Section>

      <Section n={account ? 3 : 4} title="Topics and languages" hint="Pick up to 5 topics.">
        <Lbl>Topics</Lbl>
        <ChipPicker name="niches" options={NICHES} max={5} />
        <div className="mt-5"><Lbl>Languages you create in</Lbl></div>
        <ChipPicker name="languages" options={LANGUAGES} />
      </Section>

      <Section n={account ? 4 : 5} title="Your rate card" hint="What you charge per piece of content, in rupees. Leave blank what you don't offer. You can change this any time.">
        <RateInputs />
      </Section>

      <Section n={account ? 5 : 6} title="Show your best work" hint="Links to 1–4 of your best videos, and/or upload images or a PDF portfolio (up to 10 MB each).">
        <div className="space-y-2">
          {Array.from({ length: samples }).map((_, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1.4fr]">
              <input name={`sample_title_${i}`} placeholder="What is it?" className={`${fieldCls} h-11`} />
              <input name={`sample_url_${i}`} inputMode="url" placeholder="https://…" className={`${fieldCls} h-11`} />
            </div>
          ))}
          {samples < MAX_SAMPLES && (
            <button type="button" onClick={() => setSamples((n) => n + 1)} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-dashed border-line px-4 text-[13px] font-semibold text-brand hover:border-brand"><Plus className="size-4" /> Add another link</button>
          )}
        </div>
        <label className="mt-4 block">
          <Lbl hint="JPG, PNG, WebP, GIF or PDF">Portfolio files</Lbl>
          <input type="file" name="portfolio" multiple accept="image/jpeg,image/png,image/webp,image/gif,application/pdf" className="block w-full rounded-xl border border-dashed border-line bg-mist/50 p-3 text-[13px] file:mr-3 file:rounded-full file:border-0 file:bg-brand file:px-4 file:py-2 file:text-[13px] file:font-semibold file:text-white" />
        </label>
      </Section>

      <Section n={account ? 6 : 7} title="The creator promise">
        <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-mist p-4 text-[14px] leading-snug">
          <input type="checkbox" name="consent" required className="mt-0.5 size-5 shrink-0 accent-brand" />
          <span>
            I confirm the details above are true and my followers are real. I&apos;ll follow Sky&apos;s <Link href="/influencers/guidelines" target="_blank" className="font-semibold text-brand underline">content guidelines</Link>. {DISCLOSURE}
          </span>
        </label>
      </Section>

      <div className="fixed inset-x-0 bottom-[68px] z-30 border-t border-line bg-white/90 px-4 py-3 backdrop-blur-xl sm:static sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <p className="hidden text-[13px] text-muted sm:block">We review applications within two working days.</p>
          <SubmitButton size="lg" className="w-full sm:w-auto">Send my application</SubmitButton>
        </div>
      </div>
    </ActionForm>
  );
}
