"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useState } from "react";
import { Loader2 } from "lucide-react";
import { Field, Input, Select, Textarea } from "@/components/ui/Form";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import { COUNTRIES, INDIA_STATES, KINDS, LANGUAGES, MODES, TIMEZONES, TOPICS, type WebinarActionResult } from "../types";

export type FormValues = Partial<Record<string, string | number>>;
type Props = {
  action: (prev: WebinarActionResult, fd: FormData) => Promise<WebinarActionResult>;
  values?: FormValues;
  staff?: boolean;
  submitLabel: string;
  onDoneHref?: string;
};

const STOCK_COVERS = ["/media/banners/banner-education.jpg", "/media/banners/banner-entrepreneur.jpg", "/media/banners/banner-global-network.jpg", "/media/banners/banner-handshake.jpg", "/media/banners/banner-workspace-glow.jpg", "/media/banners/banner-studio-portrait.jpg", "/media/hero/hero-city-night.jpg", "/media/hero/hero-shopping.jpg", "/media/learn/live-cohort.jpg", "/media/learn/live-video.jpg"];

function Toggle({ name, label, hint, on }: { name: string; label: string; hint?: string; on: boolean }) {
  const [v, setV] = useState(on);
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl bg-mist px-3.5 py-3">
      <div>
        <p className="text-[13px] font-medium">{label}</p>
        {hint && <p className="text-[12px] text-muted">{hint}</p>}
      </div>
      <LiquidToggle checked={v} onChange={setV} label={label} name={name} />
    </div>
  );
}

function Group({ title, children, note }: { title: string; children: React.ReactNode; note?: string }) {
  return (
    <fieldset className="space-y-4 rounded-2xl border border-line bg-white p-4 sm:p-5">
      <legend className="px-1 font-display text-[15px] font-bold">{title}</legend>
      {note && <p className="-mt-2 text-[12px] text-muted">{note}</p>}
      {children}
    </fieldset>
  );
}

export function WebinarForm({ action, values = {}, staff, submitLabel, onDoneHref }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const v = (k: string, d = "") => String(values[k] ?? d);
  const [mode, setMode] = useState(v("mode", "online"));
  const [cc, setCc] = useState(v("country_code", "IN"));
  const [error, setError] = useState<string | null>(null);
  const [, act, pending] = useActionState(async (p: WebinarActionResult, fd: FormData) => {
    const r = await action(p, fd);
    if (r) {
      setError(r.ok ? null : r.message);
      toast({ kind: r.ok ? "success" : "error", title: r.message });
      if (r.ok) {
        if (r.redirect) router.push(r.redirect);
        else if (onDoneHref) router.push(onDoneHref);
        else router.refresh();
      }
    }
    return r;
  }, undefined);
  const inPerson = mode !== "online";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => act(fd));
      }}
      className="space-y-5"
    >
      {values.id && <input type="hidden" name="id" value={v("id")} />}
      <Group title="The basics">
        <Field label="Title"><Input name="title" required minLength={5} maxLength={200} defaultValue={v("title")} placeholder="GST for new sellers: filings made simple" /></Field>
        <Field label="One-line promise" hint="Shows under the title."><Input name="subtitle" maxLength={255} defaultValue={v("subtitle")} /></Field>
        <Field label="Short summary" hint="Up to 500 characters. Shown on cards and in search results."><Textarea name="summary" maxLength={500} rows={2} defaultValue={v("summary")} className="min-h-16" /></Field>
        <Field label="About this event"><Textarea name="description" maxLength={8000} rows={5} defaultValue={v("description")} /></Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Format"><Select name="kind" defaultValue={v("kind", "webinar")}>{KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}</Select></Field>
          <Field label="Topic"><Select name="topic" defaultValue={v("topic", "start")}>{TOPICS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}</Select></Field>
          <Field label="Language"><Select name="language" defaultValue={v("language", "English")}>{LANGUAGES.map((k) => <option key={k}>{k}</option>)}</Select></Field>
        </div>
      </Group>

      <Group title="When and where">
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Mode">
          {MODES.map((m) => (
            <label key={m.key} className={cn("flex h-11 cursor-pointer items-center justify-center rounded-full text-[13px] font-semibold ring-1 ring-line transition", mode === m.key && "bg-ink text-white ring-ink")}>
              <input type="radio" name="mode" value={m.key} checked={mode === m.key} onChange={() => setMode(m.key)} className="sr-only" /> {m.label}
            </label>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Country"><Select name="country_code" value={cc} onChange={(e) => setCc(e.target.value)}>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</Select></Field>
          <Field label="Event time zone" hint="The time below is in this zone."><Select name="timezone" defaultValue={v("timezone", "Asia/Kolkata")}>{TIMEZONES.map(([z, l]) => <option key={z} value={z}>{l}</option>)}</Select></Field>
          <Field label={inPerson ? "State" : "State (optional)"}>
            {cc === "IN" ? (
              <Select name="state" defaultValue={v("state")}><option value="">{inPerson ? "Choose a state" : "Not applicable"}</option>{INDIA_STATES.map((s) => <option key={s}>{s}</option>)}</Select>
            ) : (
              <Input name="state" defaultValue={v("state")} placeholder="State / emirate / region" />
            )}
          </Field>
          <Field label={inPerson ? "City" : "City (optional)"}><Input name="city" defaultValue={v("city")} placeholder="Mumbai" /></Field>
          <Field label="Starts at"><Input type="datetime-local" name="starts_local" required defaultValue={v("starts_local")} /></Field>
          <Field label="Length (minutes)"><Input type="number" name="duration_min" min={15} max={1440} required defaultValue={v("duration_min", "90")} inputMode="numeric" /></Field>
        </div>
        {inPerson && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Venue name"><Input name="venue" defaultValue={v("venue")} placeholder="WeWork BKC" /></Field>
            <Field label="Map link" hint="Google Maps share link."><Input name="map_url" defaultValue={v("map_url")} placeholder="https://maps.google.com/…" /></Field>
            <Field label="Full address" className="sm:col-span-2"><Input name="address" defaultValue={v("address")} /></Field>
          </div>
        )}
        {mode !== "offline" && <Field label="Join link" hint="Zoom / Meet / Teams. Only registered people see it."><Input name="join_url" defaultValue={v("join_url")} placeholder="https://meet.google.com/…" /></Field>}
      </Group>

      <Group title="Seats and price">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Price per seat (₹)" hint="0 for a free event."><Input type="number" name="price" min={0} step="1" defaultValue={v("price", "0")} inputMode="decimal" /></Field>
          <Field label="Seats" hint="0 = unlimited."><Input type="number" name="capacity" min={0} defaultValue={v("capacity", "100")} inputMode="numeric" /></Field>
        </div>
        <Toggle name="waitlist_enabled" label="Waiting list when full" on={v("waitlist_enabled", "1") === "1"} />
        <Toggle name="certificate" label="Certificate of attendance" hint="For people who joined or were checked in." on={v("certificate", "0") === "1"} />
      </Group>

      <Group title="What people will see" note="One item per line. Use | to separate parts.">
        <Field label="Cover image" hint="A /media/… path or a https link."><Input name="cover" list="web-covers" defaultValue={v("cover")} placeholder="/media/banners/banner-education.jpg" /></Field>
        <datalist id="web-covers">{STOCK_COVERS.map((c) => <option key={c} value={c} />)}</datalist>
        <Field label="Who is it for?"><Input name="audience" maxLength={255} defaultValue={v("audience")} placeholder="First-time sellers, home businesses…" /></Field>
        <Field label="What you'll learn" hint="One outcome per line."><Textarea name="outcomes_text" rows={4} defaultValue={v("outcomes_text")} /></Field>
        <Field label="Agenda" hint="time | title | detail (time and detail optional)"><Textarea name="agenda_text" rows={5} defaultValue={v("agenda_text")} placeholder={"0:00 | Welcome\n0:10 | Live demo | Build the store"} /></Field>
        <Field label="Other speakers" hint="name | title | photo link"><Textarea name="speakers_text" rows={3} defaultValue={v("speakers_text")} /></Field>
        <Field label="FAQ" hint="question | answer"><Textarea name="faq_text" rows={4} defaultValue={v("faq_text")} /></Field>
      </Group>

      {staff && (
        <>
          <Group title="Host">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Host type"><Select name="host_type" defaultValue={v("host_type", "staff")}><option value="staff">Sky Brand team</option><option value="expert">Expert</option><option value="entrepreneur">Entrepreneur</option><option value="partner">Partner</option></Select></Field>
              <Field label="Linked id" hint="consultants.id for experts, eb_vendor_list.id for entrepreneurs (optional)."><Input type="number" name="host_ref_id" min={0} defaultValue={v("host_ref_id", "0")} /></Field>
              <Field label="Host name"><Input name="host_name" required defaultValue={v("host_name", "Sky Brand team")} /></Field>
              <Field label="Host title"><Input name="host_title" defaultValue={v("host_title")} /></Field>
              <Field label="Host photo" className="sm:col-span-2"><Input name="host_photo" defaultValue={v("host_photo")} placeholder="/media/people/advisor-1.jpg" /></Field>
            </div>
          </Group>
          <Group title="After the event" note="Shown on the page once it is over (good for search engines and people who missed it).">
            <Field label="Replay link"><Input name="replay_url" defaultValue={v("replay_url")} placeholder="https://… or /media/video/…" /></Field>
            <Field label="Slides link"><Input name="slides_url" defaultValue={v("slides_url")} /></Field>
            <Field label="Transcript"><Textarea name="transcript" rows={6} defaultValue={v("transcript")} /></Field>
          </Group>
          <Group title="Visibility and status" note="is_promoted and promo_weight are read by the ranking and visibility tools.">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Status"><Select name="status" defaultValue={v("status", "published")}><option value="draft">Draft</option><option value="pending">Pending review</option><option value="published">Published</option><option value="cancelled">Cancelled</option><option value="rejected">Rejected</option></Select></Field>
              <Field label="Promo weight" hint="Higher shows first."><Input type="number" name="promo_weight" min={0} max={1000} defaultValue={v("promo_weight", "0")} /></Field>
              <Field label="Note to host"><Input name="review_note" defaultValue={v("review_note")} /></Field>
            </div>
            <Toggle name="is_promoted" label="Promoted" hint="Leads rails and the home strip." on={v("is_promoted") === "1"} />
            <Toggle name="is_featured" label="Featured" on={v("is_featured") === "1"} />
          </Group>
        </>
      )}

      {error && <p role="alert" className="rounded-xl border border-sale/30 bg-sale/5 px-4 py-3 text-sm text-sale">{error}</p>}
      <button disabled={pending} className="inline-flex h-12 items-center gap-2 rounded-full bg-brand px-8 text-[15px] font-semibold text-white shadow-glow hover:bg-brand-600 disabled:opacity-60">
        {pending && <Loader2 className="size-4 animate-spin" />} {submitLabel}
      </button>
    </form>
  );
}
