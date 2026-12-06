"use client";

import { useState } from "react";
import { Check, Megaphone, Star, UserRoundSearch, X } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { cn } from "@/lib/utils";
import { formatINR } from "@/lib/format";
import { createCampaignAction, rateAction, recordConversionAction, requestManagerAction, reviewAction } from "../actions";
import { BRIEF_TEMPLATE, DELIVERABLES, DISCLOSURE, GOALS, NICHES, PAY_MODELS, PLATFORMS, RIGHTS } from "../config";
import type { CreatorCard as Card } from "../queries";
import { ActionForm, SubmitButton, fieldCls } from "./ActionForm";
import { CreatorCard } from "./Bits";
import { ChipPicker, Lbl } from "./Fields";

/** Directory grid with tap-to-select + sticky "Brief N creators" bar. `initial` opens the sheet for ?brief=<id>. */
export function CreatorPicker({ creators, briefed, brandName, minBudget, maxCreators, initial }: { creators: Card[]; briefed: number[]; brandName: string; minBudget: number; maxCreators: number; initial?: number }) {
  const [sel, setSel] = useState<number[]>(initial && creators.some((c) => c.id === initial) ? [initial] : []);
  const [open, setOpen] = useState(!!initial);
  const toggle = (id: number) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= maxCreators ? s : [...s, id]));
  const chosen = creators.filter((c) => sel.includes(c.id));
  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {creators.map((c) => {
          const on = sel.includes(c.id);
          return (
            <CreatorCard
              key={c.id}
              c={c}
              footer={
                <button onClick={() => toggle(c.id)} className={cn("flex h-10 w-full items-center justify-center gap-2 rounded-full text-[13px] font-semibold transition active:scale-95", on ? "bg-brand text-white" : "border border-line bg-white hover:border-ink")}>
                  {on ? <><Check className="size-4" /> Selected</> : briefed.includes(c.id) ? "Brief again" : "Select to brief"}
                </button>
              }
            />
          );
        })}
      </div>
      {sel.length > 0 && (
        <div className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+72px)] z-40 mx-auto flex max-w-xl items-center justify-between gap-3 rounded-full bg-ink p-2 pl-5 text-white shadow-lift sm:bottom-6">
          <span className="text-[13.5px] font-semibold">{sel.length} creator{sel.length > 1 ? "s" : ""} selected <span className="font-normal text-white/60">· compare quotes</span></span>
          <div className="flex gap-1.5">
            <button onClick={() => setSel([])} className="h-10 rounded-full px-3 text-[13px] text-white/70 hover:text-white">Clear</button>
            <button onClick={() => setOpen(true)} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-5 text-[13px] font-bold">Brief them <Megaphone className="size-4" /></button>
          </div>
        </div>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title="Brief a creator">
        <BriefForm chosen={chosen} brandName={brandName} minBudget={minBudget} onRemove={toggle} />
      </Sheet>
    </>
  );
}

function BriefForm({ chosen, brandName, minBudget, onRemove }: { chosen: Card[]; brandName: string; minBudget: number; onRemove: (id: number) => void }) {
  const [model, setModel] = useState<string>("fixed");
  const [qty, setQty] = useState<Record<string, number>>({ reel: 1 });
  const [text, setText] = useState(BRIEF_TEMPLATE);
  return (
    <ActionForm action={createCampaignAction} encType="multipart/form-data" className="space-y-4 p-5">
      <div className="flex flex-wrap gap-2">
        {chosen.map((c) => (
          <span key={c.id} className="inline-flex items-center gap-1.5 rounded-full bg-brand/10 py-1 pl-3 pr-1.5 text-[12.5px] font-semibold text-brand">
            {c.display_name}
            <input type="hidden" name="creator" value={c.id} />
            <button type="button" onClick={() => onRemove(c.id)} className="grid size-5 place-items-center rounded-full hover:bg-brand/20" aria-label={`Remove ${c.display_name}`}><X className="size-3" /></button>
          </span>
        ))}
        {chosen.length === 0 && <p className="text-[13px] text-sale">Select at least one creator first.</p>}
      </div>
      <label className="block"><Lbl>Campaign name</Lbl><input name="title" required minLength={4} placeholder={`${brandName} — winter launch`} className={`${fieldCls} h-11`} /></label>
      <label className="block"><Lbl>Goal</Lbl><select name="goal" className={`${fieldCls} h-11`}>{GOALS.map((g) => <option key={g.slug} value={g.slug}>{g.label}</option>)}</select></label>
      <label className="block"><Lbl hint="we add tracking to it">Product or brand link</Lbl><input name="product_link" inputMode="url" placeholder="https://…" className={`${fieldCls} h-11`} /></label>
      <div>
        <Lbl>What should they make?</Lbl>
        <div className="grid grid-cols-2 gap-2">
          {DELIVERABLES.map((d) => (
            <label key={d.slug} className={cn("flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[13px]", (qty[d.slug] ?? 0) > 0 ? "border-brand bg-brand/5" : "border-line")}>
              {d.label}
              <input name={`qty_${d.slug}`} type="number" min={0} max={10} value={qty[d.slug] ?? 0} onChange={(e) => setQty((q) => ({ ...q, [d.slug]: Number(e.target.value) }))} className="h-8 w-14 rounded-lg border border-line bg-white px-2 text-center text-[14px]" />
            </label>
          ))}
        </div>
      </div>
      <div><Lbl hint="optional">Post on</Lbl><ChipPicker name="platforms" options={PLATFORMS.map((p) => ({ slug: p.slug, label: p.label.replace(" (Twitter)", "") }))} /></div>
      <label className="block"><Lbl>How will you pay?</Lbl>
        <select name="pay_model" value={model} onChange={(e) => setModel(e.target.value)} className={`${fieldCls} h-11`}>{PAY_MODELS.map((p) => <option key={p.slug} value={p.slug}>{p.label}</option>)}</select></label>
      {model !== "per_sale" && model !== "per_lead" && (
        <label className="block"><Lbl hint={`min ${formatINR(minBudget)} per creator`}>Your offer per creator (₹)</Lbl><input name="budget" inputMode="numeric" required placeholder="10000" className={`${fieldCls} h-11`} /></label>
      )}
      {(model === "per_sale" || model === "hybrid") && <label className="block"><Lbl>Commission on each sale (%)</Lbl><input name="commission_pct" inputMode="decimal" required placeholder="10" className={`${fieldCls} h-11`} /></label>}
      {model === "per_lead" && <label className="block"><Lbl>Fee per lead (₹)</Lbl><input name="per_lead_amount" inputMode="numeric" required placeholder="150" className={`${fieldCls} h-11`} /></label>}
      <div className="grid grid-cols-2 gap-3">
        <label><Lbl>Deliver by</Lbl><input type="date" name="deadline" className={`${fieldCls} h-11`} /></label>
        <label><Lbl>Usage rights</Lbl><select name="usage_rights" className={`${fieldCls} h-11`}>{RIGHTS.map((r) => <option key={r.slug} value={r.slug}>{r.label}</option>)}</select></label>
      </div>
      <label className="block"><Lbl hint="the template already includes #ad">Brief / script</Lbl><textarea name="brief_text" rows={9} required value={text} onChange={(e) => setText(e.target.value)} className={`${fieldCls} py-3 text-[14px]`} /></label>
      <label className="block"><Lbl hint="PDF or image, optional">Attach a script or mood board</Lbl><input type="file" name="brief_file" accept="application/pdf,image/jpeg,image/png,image/webp" className="block w-full text-[13px] file:mr-3 file:rounded-full file:border-0 file:bg-ink file:px-4 file:py-2 file:text-[13px] file:font-semibold file:text-white" /></label>
      <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-warn/10 p-3 text-[13px] leading-snug"><input type="checkbox" name="disclosure" required className="mt-0.5 size-5 shrink-0 accent-brand" /><span>{DISCLOSURE} I understand creators must follow Sky&apos;s guidelines.</span></label>
      <p className="text-[12.5px] text-muted">Nothing is charged now. When you hire a creator you pay into Sky&apos;s hold; they&apos;re paid after you approve the video.</p>
      <SubmitButton size="lg" className="w-full">Send brief</SubmitButton>
    </ActionForm>
  );
}

/** "Let Sky's influencer manager find creators for me". */
export function ManagerRequest({ phone }: { phone?: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[14px] font-semibold text-white transition hover:bg-night-3 active:scale-95"><UserRoundSearch className="size-4" /> Let Sky find creators for me</button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Sky's influencer manager">
        <ActionForm action={requestManagerAction} onOk={() => setOpen(false)} className="space-y-4 p-5">
          <p className="text-[14px] text-muted">Tell us what you sell. Our influencer manager shortlists creators, negotiates prices and sets up the campaign with you.</p>
          <label className="block"><Lbl>What are you trying to achieve?</Lbl><select name="goal" className={`${fieldCls} h-11`}>{GOALS.map((g) => <option key={g.slug} value={g.slug}>{g.label}</option>)}</select></label>
          <label className="block"><Lbl hint="optional">Budget (₹)</Lbl><input name="budget" inputMode="numeric" className={`${fieldCls} h-11`} /></label>
          <div><Lbl>Topics</Lbl><ChipPicker name="niches" options={NICHES} max={5} /></div>
          <div><Lbl>Platforms</Lbl><ChipPicker name="platforms" options={PLATFORMS.map((p) => ({ slug: p.slug, label: p.label.replace(" (Twitter)", "") }))} /></div>
          <label className="block"><Lbl>About your product</Lbl><textarea name="notes" rows={4} required minLength={10} maxLength={1000} className={`${fieldCls} py-3`} placeholder="What you sell, who buys it, where…" /></label>
          <label className="block"><Lbl>Phone to call you on</Lbl><input name="phone" required defaultValue={phone ?? ""} inputMode="tel" className={`${fieldCls} h-11`} /></label>
          <SubmitButton size="lg" className="w-full">Ask the manager to call me</SubmitButton>
        </ActionForm>
      </Sheet>
    </>
  );
}

export function ReviewPanel({ id, revisionsLeft }: { id: number; revisionsLeft: number }) {
  const [mode, setMode] = useState<"approve" | "revision" | null>(null);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setMode("approve")} className={cn("inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold transition active:scale-95", mode === "approve" ? "bg-ok text-white" : "bg-ok/10 text-ok")}><Check className="size-4" /> Approve</button>
        <button onClick={() => setMode("revision")} disabled={revisionsLeft <= 0} className={cn("inline-flex h-11 items-center gap-2 rounded-full border px-5 text-sm font-semibold transition active:scale-95 disabled:opacity-50", mode === "revision" ? "border-ink bg-ink text-white" : "border-line")}>Ask for changes <span className="text-[11px] opacity-70">({revisionsLeft} left)</span></button>
      </div>
      {mode && (
        <ActionForm action={reviewAction} onOk={() => setMode(null)} className="space-y-2 rounded-2xl bg-mist p-4">
          <input type="hidden" name="id" value={id} /><input type="hidden" name="decision" value={mode} />
          <label className="block"><Lbl hint={mode === "approve" ? "optional" : "required"}>{mode === "approve" ? "A note for the creator" : "What should change?"}</Lbl><textarea name="feedback" rows={3} maxLength={600} required={mode === "revision"} className={`${fieldCls} py-2.5`} /></label>
          <SubmitButton variant={mode === "approve" ? "primary" : "dark"}>{mode === "approve" ? "Approve & release for payout" : "Send changes"}</SubmitButton>
        </ActionForm>
      )}
    </div>
  );
}

export function RatePanel({ id }: { id: number }) {
  const [stars, setStars] = useState(5);
  return (
    <ActionForm action={rateAction} className="space-y-2 rounded-2xl bg-mist p-4">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="rating" value={stars} />
      <Lbl>How was working with them?</Lbl>
      <div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" onClick={() => setStars(n)} aria-label={`${n} stars`} className="p-0.5 transition active:scale-90"><Star className={cn("size-7", n <= stars ? "fill-gold text-gold" : "text-line")} /></button>)}</div>
      <input name="comment" maxLength={500} placeholder="One line for other brands (optional)" className={`${fieldCls} h-11`} />
      <SubmitButton size="sm">Submit rating</SubmitButton>
    </ActionForm>
  );
}

export function ConversionForm({ id, model }: { id: number; model: string }) {
  const kind: "sale" | "lead" = model === "per_lead" ? "lead" : "sale";
  return (
    <ActionForm action={recordConversionAction} reset className="flex flex-wrap items-end gap-2 rounded-2xl bg-mist p-4">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="kind" value={kind} />
      {model === "hybrid" || model === "per_sale" ? (
        <label className="min-w-32 flex-1"><Lbl>Order value from this creator (₹)</Lbl><input name="order_value" inputMode="numeric" required className={`${fieldCls} h-10`} /></label>
      ) : <p className="flex-1 text-[13px]">Record one lead that came through this creator&apos;s link.</p>}
      <SubmitButton size="sm" variant="dark">{kind === "sale" ? "Record sale" : "Record lead"}</SubmitButton>
    </ActionForm>
  );
}
