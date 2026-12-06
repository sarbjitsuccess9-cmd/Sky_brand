"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, MessageSquareQuote, ThumbsDown, UploadCloud } from "lucide-react";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { raiseDisputeAction, respondAction, savePayoutAction, saveRatesAction, submitDeliverableAction, updateProfileAction } from "../actions";
import { DELIVERABLES, LANGUAGES, NICHES, PLATFORMS } from "../config";
import type { MyCreator } from "../queries";
import { ActionForm, SubmitButton, fieldCls } from "./ActionForm";
import { ChannelsEditor, ChipPicker, Lbl, RateInputs } from "./Fields";

/** Accept / quote / decline a brief. */
export function RespondPanel({ id, offer, minLabel, quoted }: { id: number; offer: number; minLabel?: string; quoted?: boolean }) {
  const [mode, setMode] = useState<"quote" | "decline" | null>(null);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {!quoted && (
          <ActionForm action={respondAction}>
            <input type="hidden" name="id" value={id} /><input type="hidden" name="decision" value="accept" />
            <SubmitButton><Check className="size-4" /> Accept{offer > 0 ? ` at ${formatINR(offer)}` : ""}</SubmitButton>
          </ActionForm>
        )}
        <button onClick={() => setMode(mode === "quote" ? null : "quote")} className={cn("inline-flex h-11 items-center gap-2 rounded-full border px-5 text-sm font-semibold transition active:scale-95", mode === "quote" ? "border-ink bg-ink text-white" : "border-line hover:border-ink")}><MessageSquareQuote className="size-4" /> {quoted ? "Change my quote" : "Quote my price"}</button>
        <button onClick={() => setMode(mode === "decline" ? null : "decline")} className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-muted hover:bg-sale/10 hover:text-sale"><ThumbsDown className="size-4" /> Decline</button>
      </div>
      <AnimatePresence initial={false}>
        {mode && (
          <motion.div key={mode} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            {mode === "quote" ? (
              <ActionForm action={respondAction} onOk={() => setMode(null)} className="grid gap-3 rounded-2xl bg-mist p-4 sm:grid-cols-[1fr_140px]">
                <input type="hidden" name="id" value={id} /><input type="hidden" name="decision" value="quote" />
                <label><Lbl hint={minLabel}>Your price (₹)</Lbl><input name="quote_amount" inputMode="numeric" required placeholder={String(offer || "")} className={`${fieldCls} h-11`} /></label>
                <label><Lbl>Days to deliver</Lbl><input name="quote_days" inputMode="numeric" placeholder="7" className={`${fieldCls} h-11`} /></label>
                <label className="sm:col-span-2"><Lbl>Note to the brand</Lbl><textarea name="note" rows={2} maxLength={500} placeholder="What's included, any extras…" className={`${fieldCls} py-2.5`} /></label>
                <div className="sm:col-span-2"><SubmitButton>Send quote</SubmitButton></div>
              </ActionForm>
            ) : (
              <ActionForm action={respondAction} onOk={() => setMode(null)} className="grid gap-3 rounded-2xl bg-mist p-4">
                <input type="hidden" name="id" value={id} /><input type="hidden" name="decision" value="decline" />
                <label><Lbl hint="optional">Why not?</Lbl><input name="note" maxLength={300} placeholder="Not my niche, dates clash…" className={`${fieldCls} h-11`} /></label>
                <div><SubmitButton variant="danger">Decline brief</SubmitButton></div>
              </ActionForm>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function DeliverableForm({ id, channels, revision }: { id: number; channels: string[]; revision?: boolean }) {
  return (
    <ActionForm action={submitDeliverableAction} encType="multipart/form-data" reset className="space-y-3 rounded-2xl border border-line bg-white p-4 sm:p-5">
      <input type="hidden" name="id" value={id} />
      <h3 className="font-display text-[16px] font-bold">{revision ? "Upload your updated version" : "Upload your video"}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <label><Lbl>What is it?</Lbl>
          <select name="kind" className={`${fieldCls} h-11`} defaultValue="reel">{DELIVERABLES.map((d) => <option key={d.slug} value={d.slug}>{d.label}</option>)}</select></label>
        <label><Lbl hint="optional">Posted on</Lbl>
          <select name="platform" className={`${fieldCls} h-11`} defaultValue=""><option value="">Not posted yet</option>{PLATFORMS.filter((p) => !channels.length || channels.includes(p.slug)).map((p) => <option key={p.slug} value={p.slug}>{p.label}</option>)}</select></label>
      </div>
      <label className="block"><Lbl hint="Drive / YouTube / Instagram link">Link to the video</Lbl><input name="link_url" inputMode="url" placeholder="https://…" className={`${fieldCls} h-11`} /></label>
      <label className="block">
        <Lbl hint="MP4, MOV or WebM up to 11 MB — or use a link above">Or upload the file</Lbl>
        <span className="flex items-center gap-3 rounded-xl border border-dashed border-line bg-mist/50 p-3"><UploadCloud className="size-5 text-brand" />
          <input type="file" name="file" accept="video/mp4,video/quicktime,video/webm,image/jpeg,image/png,image/webp,application/pdf" className="min-w-0 flex-1 text-[13px] file:mr-3 file:rounded-full file:border-0 file:bg-brand file:px-4 file:py-2 file:text-[13px] file:font-semibold file:text-white" /></span>
      </label>
      <label className="block"><Lbl hint="includes #ad">Caption you'll post</Lbl><textarea name="caption" rows={2} maxLength={600} defaultValue="#ad " className={`${fieldCls} py-2.5`} /></label>
      <SubmitButton>{revision ? "Send updated version" : "Send for review"}</SubmitButton>
    </ActionForm>
  );
}

/** Used by both sides. */
export function DisputeForm({ id }: { id: number }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button onClick={() => setOpen(true)} className="text-[13px] font-semibold text-muted underline-offset-2 hover:text-sale hover:underline">Something wrong? Raise a dispute</button>;
  return (
    <ActionForm action={raiseDisputeAction} onOk={() => setOpen(false)} className="space-y-2 rounded-2xl border border-sale/25 bg-sale/5 p-4">
      <input type="hidden" name="id" value={id} />
      <Lbl>What went wrong?</Lbl>
      <textarea name="reason" rows={3} required minLength={10} maxLength={600} className={`${fieldCls} py-2.5`} placeholder="Be specific — our influencer manager reads this." />
      <div className="flex gap-2"><SubmitButton variant="danger" size="sm">Raise dispute</SubmitButton><button type="button" onClick={() => setOpen(false)} className="h-9 rounded-full px-3 text-[13px] font-semibold text-muted">Cancel</button></div>
    </ActionForm>
  );
}

export function ProfileForm({ c }: { c: MyCreator }) {
  return (
    <ActionForm action={updateProfileAction} encType="multipart/form-data" className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <label><Lbl>Creator name</Lbl><input name="display_name" required defaultValue={c.display_name} className={`${fieldCls} h-11`} /></label>
        <label><Lbl>Profile photo</Lbl><input type="file" name="avatar" accept="image/jpeg,image/png,image/webp" className="block w-full text-[13px] file:mr-3 file:rounded-full file:border-0 file:bg-ink file:px-4 file:py-2.5 file:text-[13px] file:font-semibold file:text-white" /></label>
        <label className="sm:col-span-2"><Lbl>Headline</Lbl><input name="headline" defaultValue={c.headline ?? ""} maxLength={160} className={`${fieldCls} h-11`} /></label>
        <label className="sm:col-span-2"><Lbl>About</Lbl><textarea name="bio" rows={3} defaultValue={c.bio ?? ""} maxLength={1500} className={`${fieldCls} py-2.5`} /></label>
        <label><Lbl>City</Lbl><input name="city" required defaultValue={c.city ?? ""} className={`${fieldCls} h-11`} /></label>
        <label><Lbl>State</Lbl><input name="state" required defaultValue={c.state ?? ""} className={`${fieldCls} h-11`} /></label>
      </div>
      <div><Lbl>Channels</Lbl><ChannelsEditor defaults={c.channels} /></div>
      <div><Lbl>Topics (up to 5)</Lbl><ChipPicker name="niches" options={NICHES} defaults={c.niches} max={5} /></div>
      <div><Lbl>Languages</Lbl><ChipPicker name="languages" options={LANGUAGES} defaults={c.languages} /></div>
      <SubmitButton>Save profile</SubmitButton>
    </ActionForm>
  );
}

export function RatesForm({ c }: { c: MyCreator }) {
  return (
    <ActionForm action={saveRatesAction} className="space-y-4">
      <RateInputs defaults={c.rates} />
      <SubmitButton>Save rate card</SubmitButton>
    </ActionForm>
  );
}

export function PayoutForm({ method, hint }: { method: "upi" | "bank" | null; hint: string | null }) {
  const [m, setM] = useState<"upi" | "bank">(method ?? "upi");
  return (
    <ActionForm action={savePayoutAction} className="space-y-3">
      {hint && <p className="rounded-xl bg-ok/10 px-4 py-2.5 text-[13.5px] text-ok">Saved: <b>{hint}</b> — we only ever show a masked copy.</p>}
      <div className="inline-flex rounded-full bg-mist p-1">
        {(["upi", "bank"] as const).map((k) => (
          <button key={k} type="button" onClick={() => setM(k)} className={cn("rounded-full px-5 py-2 text-[13px] font-semibold transition", m === k ? "bg-white shadow-card" : "text-muted")}>{k === "upi" ? "UPI" : "Bank transfer"}</button>
        ))}
      </div>
      <input type="hidden" name="method" value={m} />
      {m === "upi" ? (
        <label className="block"><Lbl>UPI ID</Lbl><input name="upi" autoComplete="off" placeholder="name@okhdfcbank" className={`${fieldCls} h-11`} /></label>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="sm:col-span-2"><Lbl>Account holder</Lbl><input name="holder" autoComplete="off" className={`${fieldCls} h-11`} /></label>
          <label><Lbl>Account number</Lbl><input name="account" inputMode="numeric" autoComplete="off" className={`${fieldCls} h-11`} /></label>
          <label><Lbl>IFSC</Lbl><input name="ifsc" autoComplete="off" className={`${fieldCls} h-11 uppercase`} /></label>
        </div>
      )}
      <SubmitButton variant="dark">{hint ? "Replace payout details" : "Save payout details"}</SubmitButton>
    </ActionForm>
  );
}
