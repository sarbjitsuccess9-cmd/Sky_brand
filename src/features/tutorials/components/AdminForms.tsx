"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, Trash2 } from "lucide-react";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { filterInput } from "@/features/admin/components/AdminUI";
import { Character, CHARACTER_MOODS, CHARACTER_POSES, CHARACTER_TONES, POSE_LABEL, TONE_NAME, isMood, isPose, type CharacterMood, type CharacterPose, type CharacterTone } from "@/components/ui/characters";
import { cn } from "@/lib/utils";
import { AUDIENCE_ROLES, EXTRA_LANGS, LANGS, PANELS, parseI18n, type StepDTO, type TourDTO } from "../types";
import { deleteStepAction, deleteTourAction, duplicateTourAction, moveStepAction, moveTourAction, saveStepAction, saveTourAction, setHelpSwitchAction, setTourStatusAction } from "../actions";
import type { StepRow, TourRow } from "../queries";
import { StepCard } from "./StepCard";

const input = `${filterInput} w-full rounded-xl`;
const area = "w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-[13px] text-ink outline-none placeholder:text-faint focus:border-brand focus:ring-4 focus:ring-brand/10";

function Fld({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-faint">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11.5px] leading-snug text-muted">{hint}</span>}
    </label>
  );
}

/** Pose + expression + colour pickers with a live picture of the guide. */
export function CharacterField({ poseName = "character_pose", moodName, pose, mood, allowInherit, disabled }: { poseName?: string; moodName?: string; pose: string | null; mood?: string | null; allowInherit?: boolean; disabled?: boolean }) {
  const [p, setP] = useState<string>(pose ?? (allowInherit ? "" : "wave"));
  const [m, setM] = useState<string>(mood ?? "");
  const [tone, setTone] = useState<CharacterTone>("sky");
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-line bg-mist/40 p-3">
      <div className="shrink-0 rounded-xl bg-white p-1.5">
        <Character pose={isPose(p) ? p : "wave"} mood={isMood(m) ? m : undefined} tone={tone} size={84} animate={false} label={`Preview: ${TONE_NAME[tone]}`} />
      </div>
      <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
        <Fld label="Pose">
          <select name={poseName} value={p} onChange={(e) => setP(e.target.value)} disabled={disabled} className={input}>
            {allowInherit && <option value="">Same as the tutorial</option>}
            {CHARACTER_POSES.map((x) => <option key={x} value={x}>{POSE_LABEL[x as CharacterPose]}</option>)}
          </select>
        </Fld>
        {moodName && (
          <Fld label="Expression">
            <select name={moodName} value={m} onChange={(e) => setM(e.target.value)} disabled={disabled} className={input}>
              <option value="">Natural for the pose</option>
              {CHARACTER_MOODS.map((x) => <option key={x} value={x} className="capitalize">{x as CharacterMood}</option>)}
            </select>
          </Fld>
        )}
        <Fld label="Preview colour" hint="Preview only: guides are always Skye in the panels.">
          <select value={tone} onChange={(e) => setTone(e.target.value as CharacterTone)} className={input}>
            {CHARACTER_TONES.map((x) => <option key={x} value={x}>{TONE_NAME[x]}</option>)}
          </select>
        </Fld>
      </div>
    </div>
  );
}

export function TourMetaForm({ tour, allTours, canEdit }: { tour?: TourRow; allTours: { slug: string; title: string }[]; canEdit: boolean }) {
  const i18n = parseI18n(tour?.i18n);
  const aud = !tour || tour.audience === "all" ? [] : tour.audience.split(",");
  return (
    <ActionForm action={saveTourAction} className="space-y-4">
      {tour && <input type="hidden" name="id" value={tour.id} />}
      <fieldset disabled={!canEdit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Fld label="Title (English)"><input name="title" defaultValue={tour?.title} required minLength={3} maxLength={160} className={input} placeholder="Your Business Engine in 60 seconds" /></Fld>
          <Fld label="Address" hint="Lowercase, dashes. Shows in /help/tutorials/address."><input name="slug" defaultValue={tour?.slug} required pattern="[a-z0-9][a-z0-9\-]{1,78}[a-z0-9]" className={input} placeholder="engine-start" /></Fld>
        </div>
        <Fld label="Summary (English)"><input name="summary" defaultValue={tour?.summary} maxLength={400} className={input} placeholder="One friendly line about what people will learn." /></Fld>
        <div className="grid gap-3 sm:grid-cols-3">
          <Fld label="Type">
            <select name="kind" defaultValue={tour?.kind ?? "tour"} className={input}><option value="tour">Guided tour (steps)</option><option value="tip">Tip (one card)</option></select>
          </Fld>
          <Fld label="Panel">
            <select name="panel" defaultValue={tour?.panel ?? "engine"} className={input}>
              {PANELS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
              <option value="any">Any panel</option>
            </select>
          </Fld>
          <Fld label="Status">
            <select name="status" defaultValue={tour?.status ?? "draft"} className={input}><option value="draft">Draft (hidden)</option><option value="published">Published</option></select>
          </Fld>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Fld label="Page it belongs to" hint="/engine/pdf = that page only · /engine/billing/* = that page and below · empty = the whole panel."><input name="route" defaultValue={tour?.route} className={input} placeholder="/engine/pdf" /></Fld>
          <Fld label="Next tutorial" hint="Offered when this one is finished, and sent as an inbox note.">
            <select name="next_slug" defaultValue={tour?.next_slug ?? ""} className={input}>
              <option value="">None</option>
              {allTours.filter((t) => t.slug !== tour?.slug).map((t) => <option key={t.slug} value={t.slug}>{t.title}</option>)}
            </select>
          </Fld>
        </div>
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-faint">Who sees it <span className="font-normal normal-case text-muted">(none ticked = everyone in the panel)</span></p>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            {AUDIENCE_ROLES.map((r) => (
              <label key={r} className="flex items-center gap-1.5 text-[13px] font-medium capitalize"><input type="checkbox" name="audience" value={r} defaultChecked={aud.includes(r)} className="size-4 accent-[#1463ff]" /> {r}</label>
            ))}
          </div>
        </div>
        <CharacterField pose={tour?.character_pose ?? "wave"} />
        <div className="grid gap-3 sm:grid-cols-4">
          <Fld label="Minutes"><input name="est_minutes" type="number" min={1} max={60} defaultValue={tour?.est_minutes ?? 1} className={input} /></Fld>
          <Fld label="Order"><input name="sort_order" type="number" defaultValue={tour?.sort_order ?? 100} className={input} /></Fld>
          <Fld label="Academy link" className="sm:col-span-2"><input name="learn_href" defaultValue={tour?.learn_href ?? ""} className={input} placeholder="/learn/some-course" /></Fld>
        </div>
        <Fld label="Intro loop / video (optional)" hint="https:// or /media path to a short silent mp4/webm. Shown on the public tutorial page."><input name="video_url" defaultValue={tour?.video_url ?? ""} className={input} /></Fld>
        <label className="flex items-start gap-2 text-[13px] font-medium"><input type="checkbox" name="auto_offer" value="1" defaultChecked={!!tour?.auto_offer} className="mt-0.5 size-4 accent-[#1463ff]" /> <span>Offer this tour the first time someone opens the page<span className="block text-[12px] font-normal text-muted">A small card asks &ldquo;Want a quick tour?&rdquo;. They can say not now and it never nags again.</span></span></label>
        {EXTRA_LANGS.map((l) => (
          <div key={l.code} className="rounded-2xl border border-line p-3">
            <p className="mb-2 text-[12px] font-bold">{l.label} <span className="font-normal text-muted">({l.native}). Empty fields fall back to English.</span></p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Fld label={`Title (${l.label})`}><input name={`title_${l.code}`} defaultValue={i18n[l.code]?.title ?? ""} lang={l.code} className={input} /></Fld>
              <Fld label={`Summary (${l.label})`}><input name={`summary_${l.code}`} defaultValue={i18n[l.code]?.summary ?? ""} lang={l.code} className={input} /></Fld>
            </div>
          </div>
        ))}
      </fieldset>
      {canEdit && <div className="flex justify-end"><SubmitButton>{tour ? "Save tutorial" : "Create tutorial"}</SubmitButton></div>}
    </ActionForm>
  );
}

export function StepForm({ tourId, step, canEdit, canDelete, index, count, defaultOpen }: { tourId: number; step?: StepRow; canEdit: boolean; canDelete: boolean; index?: number; count?: number; defaultOpen?: boolean }) {
  const i18n = parseI18n(step?.i18n);
  const form = (
    <ActionForm action={saveStepAction} className="space-y-3" resetOnSuccess={!step}>
      <input type="hidden" name="tour_id" value={tourId} />
      {step && <input type="hidden" name="id" value={step.id} />}
      {step?.image && <input type="hidden" name="image_keep" value={step.image} />}
      <fieldset disabled={!canEdit} className="space-y-3">
        <Fld label="Step title (English)"><input name="title" defaultValue={step?.title} required maxLength={160} className={input} placeholder="Add your products" /></Fld>
        <Fld label="What it says (English)" hint="Plain, friendly words. One idea per step."><textarea name="body" defaultValue={step?.body} required rows={3} maxLength={2000} className={area} /></Fld>
        <Fld label="Checklist (optional, one tick per line)"><textarea name="checklist" defaultValue={step?.checklist ?? ""} rows={2} className={area} /></Fld>
        <div className="grid gap-3 sm:grid-cols-3">
          <Fld label="Spotlight this" hint="CSS selector, e.g. aside a[href=&quot;/engine/orders&quot;]. Empty = a centred card. If it is not on the page the card centres by itself." className="sm:col-span-2"><input name="selector" defaultValue={step?.selector ?? ""} className={`${input} font-mono`} /></Fld>
          <Fld label="Card position"><select name="placement" defaultValue={step?.placement ?? "auto"} className={input}>{["auto", "top", "bottom", "left", "right"].map((p) => <option key={p} value={p} className="capitalize">{p}</option>)}</select></Fld>
        </div>
        <Fld label="Open this page first (optional)" hint="Only for tours that move between pages. Later steps without a page stay on the last one."><input name="route" defaultValue={step?.route ?? ""} className={input} placeholder="/engine/billing" /></Fld>
        <CharacterField poseName="character_pose" moodName="character_mood" pose={step?.character_pose ?? null} mood={step?.character_mood ?? null} allowInherit />
        <div className="grid gap-3 sm:grid-cols-2">
          <Fld label="Picture (upload)" hint="JPG, PNG, WebP or SVG up to 10 MB. 16:9 looks best."><input type="file" name="image_file" accept="image/*" className="block w-full text-[12.5px]" /></Fld>
          <Fld label="…or picture link"><input name="image_url" placeholder="/media/… or https://…" className={input} /></Fld>
        </div>
        {step?.image && <label className="flex items-center gap-2 text-[12.5px]"><input type="checkbox" name="image_remove" value="1" className="size-4 accent-[#1463ff]" /> Remove the current picture ({step.image.split("/").pop()})</label>}
        <Fld label="Short loop (optional)" hint="https:// or /media mp4/webm. Plays muted and loops; hidden for people who prefer reduced motion."><input name="video_url" defaultValue={step?.video_url ?? ""} className={input} /></Fld>
        <div className="grid gap-3 sm:grid-cols-2">
          <Fld label="Button label (optional)"><input name="cta_label" defaultValue={step?.cta_label ?? ""} maxLength={80} className={input} placeholder="Open billing" /></Fld>
          <Fld label="Button goes to"><input name="cta_href" defaultValue={step?.cta_href ?? ""} className={input} placeholder="/engine/billing" /></Fld>
        </div>
        {EXTRA_LANGS.map((l) => (
          <div key={l.code} className="rounded-2xl border border-line p-3">
            <p className="mb-2 text-[12px] font-bold">{l.label} <span className="font-normal text-muted">({l.native}). Empty fields fall back to English.</span></p>
            <div className="space-y-2.5">
              <Fld label="Title"><input name={`title_${l.code}`} defaultValue={i18n[l.code]?.title ?? ""} lang={l.code} className={input} /></Fld>
              <Fld label="Text"><textarea name={`body_${l.code}`} defaultValue={i18n[l.code]?.body ?? ""} lang={l.code} rows={3} className={area} /></Fld>
              <Fld label="Checklist (one per line)"><textarea name={`checklist_${l.code}`} defaultValue={i18n[l.code]?.checklist ?? ""} lang={l.code} rows={2} className={area} /></Fld>
              <Fld label="Button label"><input name={`cta_${l.code}`} defaultValue={i18n[l.code]?.cta ?? ""} lang={l.code} className={input} /></Fld>
            </div>
          </div>
        ))}
      </fieldset>
      {canEdit && <div className="flex justify-end"><SubmitButton>{step ? "Save step" : "Add step"}</SubmitButton></div>}
    </ActionForm>
  );
  if (!step) return form;
  return (
    <details open={defaultOpen} className="group rounded-2xl border border-line bg-white">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-3.5 py-3 marker:hidden">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-[12px] font-bold text-white">{(index ?? 0) + 1}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13.5px] font-semibold">{step.title}</span>
          <span className="block truncate font-mono text-[11px] text-muted">{step.selector || "centred card"}{step.route ? ` · opens ${step.route}` : ""}</span>
        </span>
        <span className="text-[12px] font-semibold text-brand group-open:hidden">Edit</span>
        <span className="hidden text-[12px] font-semibold text-muted group-open:inline">Close</span>
      </summary>
      <div className="space-y-3 border-t border-line p-4">
        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <ActionForm action={moveStepAction}><input type="hidden" name="id" value={step.id} /><input type="hidden" name="dir" value="up" /><SubmitButton variant="outline" size="sm"><ArrowUp className="size-3.5" /> Up</SubmitButton></ActionForm>
            <ActionForm action={moveStepAction}><input type="hidden" name="id" value={step.id} /><input type="hidden" name="dir" value="down" /><SubmitButton variant="outline" size="sm"><ArrowDown className="size-3.5" /> Down</SubmitButton></ActionForm>
            <span className="text-[12px] text-muted">Step {(index ?? 0) + 1} of {count}</span>
          </div>
        )}
        {form}
        {canDelete && (
          <ActionForm action={deleteStepAction} className="flex justify-end border-t border-line pt-3">
            <input type="hidden" name="id" value={step.id} />
            <ConfirmButton confirmLabel="Click again to remove"><Trash2 className="size-3.5" /> Remove step</ConfirmButton>
          </ActionForm>
        )}
      </div>
    </details>
  );
}

/** What the person will see, step by step, in English or Hindi. */
export function TourPreview({ tour }: { tour: TourDTO }) {
  const [lang, setLang] = useState("en");
  const [i, setI] = useState(0);
  const step: StepDTO | undefined = tour.steps[Math.min(i, tour.steps.length - 1)];
  if (!step) return <p className="rounded-2xl border border-dashed border-line p-5 text-center text-[13px] text-muted">Add a step to see the preview.</p>;
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex rounded-full border border-line p-0.5 text-[11.5px] font-semibold" role="group" aria-label="Preview language">
          {LANGS.map((l) => <button key={l.code} type="button" onClick={() => setLang(l.code)} aria-pressed={lang === l.code} className={cn("rounded-full px-2.5 py-1", lang === l.code ? "bg-ink text-white" : "text-muted hover:text-ink")}>{l.code === "en" ? "EN" : l.native}</button>)}
        </div>
        <div className="flex items-center gap-1 text-[12px]">
          <button type="button" onClick={() => setI((v) => Math.max(0, v - 1))} disabled={i === 0} className="h-8 rounded-full border border-line px-3 font-semibold disabled:opacity-40">Back</button>
          <button type="button" onClick={() => setI((v) => Math.min(tour.steps.length - 1, v + 1))} disabled={i >= tour.steps.length - 1} className="h-8 rounded-full border border-line px-3 font-semibold disabled:opacity-40">Next</button>
        </div>
      </div>
      <StepCard step={step} tour={tour} lang={lang} index={Math.min(i, tour.steps.length - 1)} total={tour.steps.length} />
      <p className="px-1 text-[11.5px] text-muted">{step.selector ? <>Spotlights <code className="rounded bg-mist px-1 font-mono">{step.selector}</code></> : "A centred card, nothing spotlighted."}</p>
    </div>
  );
}

/* ── small buttons used on the list and editor ─────────────────────────────── */
export function StatusButton({ id, published, canEdit }: { id: number; published: boolean; canEdit: boolean }) {
  if (!canEdit) return null;
  return (
    <ActionForm action={setTourStatusAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={published ? "draft" : "published"} />
      <SubmitButton variant={published ? "outline" : "ok"} size="sm">{published ? <><EyeOff className="size-3.5" /> Switch off</> : <><Eye className="size-3.5" /> Publish</>}</SubmitButton>
    </ActionForm>
  );
}
export function MoveTour({ id }: { id: number }) {
  return (
    <div className="inline-flex gap-1">
      {(["up", "down"] as const).map((d) => (
        <ActionForm key={d} action={moveTourAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="dir" value={d} /><button type="submit" aria-label={`Move ${d}`} className="grid size-7 place-items-center rounded-full border border-line hover:border-ink">{d === "up" ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />}</button></ActionForm>
      ))}
    </div>
  );
}
export function DuplicateButton({ id }: { id: number }) {
  return <ActionForm action={duplicateTourAction}><input type="hidden" name="id" value={id} /><SubmitButton variant="outline" size="sm"><Copy className="size-3.5" /> Duplicate</SubmitButton></ActionForm>;
}
export function DeleteTour({ id }: { id: number }) {
  return (
    <ActionForm action={deleteTourAction}>
      <input type="hidden" name="id" value={id} />
      <ConfirmButton confirmLabel="Click again to delete for good"><Trash2 className="size-3.5" /> Delete tutorial</ConfirmButton>
    </ActionForm>
  );
}
export function HelpSwitch({ flag, on, canEdit, label }: { flag: "help_drawer" | "help_offers"; on: boolean; canEdit: boolean; label: string }) {
  if (!canEdit) return <span className="inline-flex h-8 items-center rounded-full border border-line px-3 text-[12px] font-semibold text-muted">{label}: {on ? "On" : "Off"}</span>;
  return (
    <ActionForm action={setHelpSwitchAction}>
      <input type="hidden" name="flag" value={flag} />
      <input type="hidden" name="enabled" value={on ? "0" : "1"} />
      <SubmitButton variant={on ? "outline" : "primary"} size="sm">{`${label}: ${on ? "On (turn off)" : "Off (turn on)"}`}</SubmitButton>
    </ActionForm>
  );
}
