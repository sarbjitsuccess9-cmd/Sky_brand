"use client";

import { useState } from "react";
import "../occasions.css";
import { Plus, Trash2 } from "lucide-react";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { OccasionWordmark } from "@/components/layout/OccasionWordmark";
import { addOccasionDate, deleteOccasion, deleteOccasionDate, deleteRush, saveOccasion, saveRush, saveSettings, toggleOccasion } from "../actions";
import type { OccRow, DateRow } from "../queries";
import type { OccSettings } from "../types";
import { hhmm } from "../calendar";

const input = "h-9 w-full rounded-xl border border-line bg-white px-3 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
const area = "w-full rounded-xl border border-line bg-white px-3 py-2 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
const label = "block text-[11px] font-medium uppercase tracking-wider text-faint";
const check = "flex items-center gap-2 text-[13px] text-ink";
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export type MotifOpt = { key: string; label: string; tone: string };

/** The big editor for one occasion: copy, logo style (live preview, light and dark), switches, window. */
export function OccasionForm({ occ, motifs }: { occ?: OccRow; motifs: MotifOpt[] }) {
  const [motif, setMotif] = useState(occ?.motif ?? motifs[0]!.key);
  const [a, setA] = useState(occ?.color_a ?? "");
  const [b, setB] = useState(occ?.color_b ?? "");
  const [tone, setTone] = useState<string>(occ?.tone ?? "festive");
  const hex = /^#[0-9a-fA-F]{6}$/;
  const colours = hex.test(a) && hex.test(b);
  const year = new Date().getFullYear();
  return (
    <ActionForm action={saveOccasion} className="grid gap-5 lg:grid-cols-[1fr_380px]">
      {occ && <input type="hidden" name="id" value={occ.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={label}>Name<input name="name" required defaultValue={occ?.name ?? ""} placeholder="Diwali" className={`${input} mt-1`} /></label>
        <label className={label}>Web name<input name="slug" defaultValue={occ?.slug ?? ""} placeholder="diwali (made from the name if empty)" className={`${input} mt-1`} /></label>
        <label className={label}>Kind
          <select name="category" defaultValue={occ?.category ?? "festival"} className={`${input} mt-1`}>
            <option value="national">National day</option><option value="remembrance">Remembrance</option><option value="festival">Festival</option><option value="awareness">Awareness day</option>
          </select>
        </label>
        <label className={label}>Where
          <select name="region" defaultValue={occ?.region ?? "in"} className={`${input} mt-1`}><option value="in">India</option><option value="global">Global</option></select>
        </label>
        <label className={label}>Mood
          <select name="tone" value={tone} onChange={(e) => setTone(e.target.value)} className={`${input} mt-1`}>
            <option value="festive">Festive (motion, offers allowed)</option><option value="calm">Calm (gentle)</option><option value="solemn">Solemn (no motion, no offers, no rush)</option>
          </select>
        </label>
        <label className={label}>Priority (higher wins when days overlap)<input name="priority" type="number" min={0} max={999} defaultValue={occ?.priority ?? 50} className={`${input} mt-1`} /></label>
        <label className={`${label} sm:col-span-2`}>Banner headline<input name="headline" defaultValue={occ?.headline ?? ""} placeholder="Shubh Deepavali" className={`${input} mt-1`} /></label>
        <label className={`${label} sm:col-span-2`}>Banner line<input name="subline" defaultValue={occ?.subline ?? ""} maxLength={255} className={`${input} mt-1`} /><span className="mt-1 block text-[11px] normal-case tracking-normal text-faint">{"{year}"} becomes the year of the day.</span></label>
        <label className={label}>Button text<input name="cta_label" defaultValue={occ?.cta_label ?? ""} placeholder="Shop festive gifts" className={`${input} mt-1`} /></label>
        <label className={label}>Button link<input name="cta_href" defaultValue={occ?.cta_href ?? ""} placeholder="/shop/deals" className={`${input} mt-1`} /></label>
        <label className={`${label} sm:col-span-2`}>&ldquo;Did you know&rdquo; title<input name="history_title" defaultValue={occ?.history_title ?? ""} className={`${input} mt-1`} /></label>
        <label className={`${label} sm:col-span-2`}>&ldquo;Did you know&rdquo; text<textarea name="history_body" rows={5} defaultValue={occ?.history_body ?? ""} className={`${area} mt-1`} /><span className="mt-1 block text-[11px] normal-case tracking-normal text-faint">Plain, factual, in your own words. Shown in the banner and on the occasion page.</span></label>
        <fieldset className="grid grid-cols-2 gap-2 rounded-xl border border-line p-3 sm:col-span-2 sm:grid-cols-5">
          <legend className="px-1 text-[11px] font-medium uppercase tracking-wider text-faint">Show it</legend>
          <label className={check}><input type="checkbox" name="enabled" defaultChecked={occ ? occ.enabled === 1 : true} />On</label>
          <label className={check}><input type="checkbox" name="logo_on" defaultChecked={occ ? occ.logo_on === 1 : true} />Logo</label>
          <label className={check}><input type="checkbox" name="banner_on" defaultChecked={occ ? occ.banner_on === 1 : true} />Banner</label>
          <label className={check}><input type="checkbox" name="history_on" defaultChecked={occ ? occ.history_on === 1 : true} />History</label>
          <label className={check}><input type="checkbox" name="app_on" defaultChecked={occ ? occ.app_on === 1 : true} />App</label>
        </fieldset>
      </div>

      <div className="space-y-3">
        <div className="sticky top-3 space-y-3">
          <label className={label}>Logo style
            <select name="motif" value={motif} onChange={(e) => setMotif(e.target.value)} className={`${input} mt-1`}>
              {motifs.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
            </select>
          </label>
          <div className="grid place-items-center rounded-2xl border border-line bg-white px-3 py-8"><OccasionWordmark motif={motif} a={colours ? a : null} b={colours ? b : null} year={year} className="whitespace-nowrap text-[40px] sm:text-[40px]" /></div>
          <div className="grid place-items-center rounded-2xl bg-night px-3 py-8"><OccasionWordmark motif={motif} dark a={colours ? a : null} b={colours ? b : null} year={year} className="whitespace-nowrap text-[40px] sm:text-[40px]" /></div>
          {tone === "solemn" && <p className="rounded-xl bg-mist p-2.5 text-[12px] text-muted">Solemn days never use motion, offers or rush-hour effects, and show the banner only on the day.</p>}
          <div className="grid grid-cols-2 gap-2">
            <label className={label}>Colour A (optional)<input name="color_a" value={a} onChange={(e) => setA(e.target.value)} placeholder="#b45309" className={`${input} mt-1 font-mono`} /></label>
            <label className={label}>Colour B<input name="color_b" value={b} onChange={(e) => setB(e.target.value)} placeholder="#f59e0b" className={`${input} mt-1 font-mono`} /></label>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <label className={label}>Every year: month<input name="fixed_month" type="number" min={1} max={12} defaultValue={occ?.fixed_month ?? ""} className={`${input} mt-1`} /></label>
            <label className={label}>day<input name="fixed_day" type="number" min={1} max={31} defaultValue={occ?.fixed_day ?? ""} className={`${input} mt-1`} /></label>
            <label className={label}>Days before<input name="lead_days" type="number" min={0} max={14} defaultValue={occ?.lead_days ?? 1} className={`${input} mt-1`} /></label>
            <label className={label}>Days after<input name="tail_days" type="number" min={0} max={14} defaultValue={occ?.tail_days ?? 0} className={`${input} mt-1`} /></label>
          </div>
          <p className="text-[11.5px] text-muted">Fixed month and day repeat every year. Festivals that follow the moon use the dates list instead (leave month and day empty).</p>
          <div className="flex flex-wrap gap-2"><SubmitButton>{occ ? "Save occasion" : "Add occasion"}</SubmitButton></div>
        </div>
      </div>
    </ActionForm>
  );
}

export function DeleteOccasionButton({ id, seed }: { id: number; seed: boolean }) {
  if (seed) return <span className="text-[12px] text-muted">Ships with Sky: switch it off instead of deleting.</span>;
  return (
    <ActionForm action={deleteOccasion}>
      <input type="hidden" name="id" value={id} />
      <ConfirmButton confirmLabel="Click again to delete"><Trash2 className="size-3.5" /> Delete occasion</ConfirmButton>
    </ActionForm>
  );
}

export function DatesEditor({ occasionId, dates }: { occasionId: number; dates: DateRow[] }) {
  return (
    <div>
      <ul className="divide-y divide-line rounded-xl border border-line bg-white text-[13px]">
        {dates.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <span className="font-medium">{d.starts_on === d.ends_on ? d.starts_on : `${d.starts_on} to ${d.ends_on}`}{d.note && <span className="ml-2 text-[12px] font-normal text-muted">{d.note}</span>}</span>
            <ActionForm action={deleteOccasionDate}>
              <input type="hidden" name="id" value={d.id} /><input type="hidden" name="occasion_id" value={occasionId} />
              <ConfirmButton confirmLabel="Remove"><Trash2 className="size-3.5" /></ConfirmButton>
            </ActionForm>
          </li>
        ))}
        {dates.length === 0 && <li className="px-3 py-3 text-[13px] text-muted">No dates listed. If this day repeats on a fixed date, set it on the form; otherwise add the dates below.</li>}
      </ul>
      <ActionForm action={addOccasionDate} resetOnSuccess className="mt-3 grid items-end gap-2 sm:grid-cols-[150px_150px_1fr_auto]">
        <input type="hidden" name="occasion_id" value={occasionId} />
        <label className={label}>First day<input type="date" name="starts_on" required className={`${input} mt-1`} /></label>
        <label className={label}>Last day<input type="date" name="ends_on" className={`${input} mt-1`} /></label>
        <label className={label}>Note<input name="note" maxLength={160} placeholder="Estimated for Delhi; confirm locally" className={`${input} mt-1`} /></label>
        <SubmitButton variant="dark"><Plus className="size-3.5" /> Add date</SubmitButton>
      </ActionForm>
    </div>
  );
}

export function ToggleOccasion({ id, on }: { id: number; on: boolean }) {
  return (
    <ActionForm action={toggleOccasion}>
      <input type="hidden" name="id" value={id} /><input type="hidden" name="enabled" value={on ? "0" : "1"} />
      <SubmitButton size="xs" variant={on ? "ok" : "outline"} title={on ? "Click to switch off" : "Click to switch on"}>{on ? "On" : "Off"}</SubmitButton>
    </ActionForm>
  );
}

export function SettingsForm({ s }: { s: OccSettings }) {
  return (
    <ActionForm action={saveSettings} className="grid max-w-3xl gap-4">
      <div className="grid gap-2.5 sm:grid-cols-2">
        <label className={check}><input type="checkbox" name="logo_on" defaultChecked={s.logo} />Themed logo on occasion days</label>
        <label className={check}><input type="checkbox" name="banner_on" defaultChecked={s.banner} />Occasion banner and &ldquo;did you know&rdquo; card</label>
        <label className={check}><input type="checkbox" name="splash_on" defaultChecked={s.splash} />Splash greeting in the mobile app (once a day)</label>
        <label className={check}><input type="checkbox" name="icons_on" defaultChecked={s.icons} />Tab icon / app icon badge where supported</label>
        <label className={check}><input type="checkbox" name="rush_on" defaultChecked={s.rush} />Rush-hour highlights</label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={label}>Which days to show
          <select name="region" defaultValue={s.region} className={`${input} mt-1`}><option value="in">India days and global days</option><option value="global">Global days only</option></select>
        </label>
        <label className={label}>Time offset from UTC, in minutes (India = 330)
          <input name="tz_minutes" type="number" min={-720} max={840} defaultValue={s.tz} className={`${input} mt-1`} />
        </label>
      </div>
      <div><SubmitButton>Save settings</SubmitButton></div>
    </ActionForm>
  );
}

/** One rush-hour window (or a blank one to add). */
export function RushForm({ w }: { w?: { id: number; label: string; days: string; s: number; e: number; headline: string; offer: string; cta: { label: string; href: string } | null; style: string; enabled: number } }) {
  return (
    <>
    <ActionForm action={saveRush} resetOnSuccess={!w} className="grid gap-3 md:grid-cols-6">
      {w && <input type="hidden" name="id" value={w.id} />}
      <label className={`${label} md:col-span-2`}>Name<input name="label" required defaultValue={w?.label ?? ""} placeholder="Evening rush" className={`${input} mt-1`} /></label>
      <label className={label}>From (IST)<input name="start" type="time" required defaultValue={w ? hhmm24(w.s) : ""} className={`${input} mt-1`} /></label>
      <label className={label}>Until<input name="end" type="time" required defaultValue={w ? hhmm24(w.e) : ""} className={`${input} mt-1`} /></label>
      <label className={label}>Effect
        <select name="style" defaultValue={w?.style ?? "glow"} className={`${input} mt-1`}><option value="glow">Soft glow</option><option value="pulse">Pulse</option><option value="sweep">Travelling light</option></select>
      </label>
      <label className={`${check} self-end pb-2`}><input type="checkbox" name="enabled" defaultChecked={w ? w.enabled === 1 : true} />On</label>
      <label className={`${label} md:col-span-3`}>Headline<input name="headline" defaultValue={w?.headline ?? ""} className={`${input} mt-1`} /></label>
      <label className={`${label} md:col-span-3`}>Offer line (only say what is true and live)<input name="offer" defaultValue={w?.offer ?? ""} className={`${input} mt-1`} /></label>
      <label className={`${label} md:col-span-2`}>Button text<input name="cta_label" defaultValue={w?.cta?.label ?? ""} className={`${input} mt-1`} /></label>
      <label className={`${label} md:col-span-2`}>Button link<input name="cta_href" defaultValue={w?.cta?.href ?? ""} placeholder="/shop/deals" className={`${input} mt-1`} /></label>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 md:col-span-2">
        {DAYS.map((d, i) => (
          <label key={d} className="flex items-center gap-1 text-[12px]"><input type="checkbox" name={`d${i + 1}`} defaultChecked={w ? w.days[i] === "1" : true} />{d}</label>
        ))}
      </div>
      <div className="flex items-center gap-2 md:col-span-6">
        <SubmitButton size="sm">{w ? "Save window" : "Add window"}</SubmitButton>
      </div>
    </ActionForm>
    {w && <div className="mt-1"><DeleteRush id={w.id} /></div>}
    </>
  );
}
const hhmm24 = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

function DeleteRush({ id }: { id: number }) {
  // its own form, placed beside (not inside) the save form: nested forms are not valid HTML
  return (
    <ActionForm action={deleteRush} className="inline">
      <input type="hidden" name="id" value={id} />
      <ConfirmButton confirmLabel="Click again to delete"><Trash2 className="size-3.5" /> Delete</ConfirmButton>
    </ActionForm>
  );
}
