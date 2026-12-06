"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calculator, CalendarClock, CheckCircle2, CreditCard, FileText, Landmark, Loader2, LifeBuoy, Lock, Mail, Megaphone, MessageCircle, Network, Phone, PhoneCall, Receipt, Scale, Store, Video, Warehouse,
} from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { cn } from "@/lib/utils";
import { cancelMyRequestAction, submitRequestAction } from "../actions";
import { CallbackDrawer, ChatDrawer } from "./SupportActions";
import type { ContactOption, MyRequest } from "../contact";

// "Talk to us" hub. Renders whatever the registry (sky_contact_options) offers this viewer. Use <ContactHubServer topic="…" />
// in server pages; it fetches the options and renders this. Everything here is data-driven — add an option in Admin → Support.
const ICONS = { Calculator, CalendarClock, CreditCard, FileText, Landmark, LifeBuoy, Mail, Megaphone, MessageCircle, Network, Phone, PhoneCall, Receipt, Scale, Store, Video, Warehouse } as const;
const KIND_LABEL: Record<string, string> = { chat: "Live chat", callback: "Call-back", voice_call: "Phone", video_call: "Video call", meeting: "Meeting", request_form: "Request", email: "Email" };
const sla = (m: number) => (m <= 60 ? `within ${m} min` : m < 1440 ? `within ${Math.round(m / 60)} h` : `within ${Math.round(m / 1440)} day${m >= 2880 ? "s" : ""}`);
const STATUS: Record<string, { label: string; cls: string }> = {
  requested: { label: "Finding a specialist", cls: "bg-warn/15 text-warn" },
  assigned: { label: "Assigned", cls: "bg-brand-50 text-brand" },
  in_progress: { label: "In progress", cls: "bg-brand-50 text-brand" },
  done: { label: "Done", cls: "bg-ok/10 text-ok" },
  cancelled: { label: "Cancelled", cls: "bg-mist text-muted" },
};
const field = "mt-1 h-11 w-full rounded-xl border border-line bg-white px-3 text-[14px] outline-none focus:border-brand";

export function ContactHub({ options, requests = [], title = "Talk to us", signedIn, billingHref = "/engine/billing" }: { options: ContactOption[]; requests?: MyRequest[]; title?: string; signedIn: boolean; billingHref?: string }) {
  const [active, setActive] = useState<ContactOption | null>(null);
  const router = useRouter();
  const open = (o: ContactOption) => {
    if (o.locked) return;
    if (o.kind === "email" && o.contactValue) return void (window.location.href = `mailto:${o.contactValue}`);
    if (o.kind === "voice_call" && o.contactValue) return void (window.location.href = `tel:${o.contactValue}`);
    setActive(o);
  };
  const close = () => setActive(null);
  return (
    <section aria-label={title}>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {options.map((o) => {
          const Icon = ICONS[(o.icon ?? "LifeBuoy") as keyof typeof ICONS] ?? LifeBuoy;
          return (
            <button key={o.key} type="button" onClick={() => open(o)} disabled={Boolean(o.locked)} className={cn("group flex gap-3 rounded-2xl border bg-white p-4 text-left transition", o.locked ? "cursor-not-allowed border-line opacity-70" : "border-line hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-lift")}>
              <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", o.locked ? "bg-mist text-faint" : "bg-brand-50 text-brand")}>{o.locked ? <Lock className="size-5" /> : <Icon className="size-5" />}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate text-[15px] font-semibold">{o.label}</span>
                  <span className="shrink-0 rounded-full bg-mist px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">{KIND_LABEL[o.kind]}</span>
                </span>
                {o.blurb && <span className="mt-0.5 block text-[13px] text-muted">{o.blurb}</span>}
                <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px]">
                  {o.locked ? (
                    <Link href={billingHref} onClick={(e) => e.stopPropagation()} className="font-semibold text-brand">{o.locked} →</Link>
                  ) : (
                    <>
                      {o.kind === "chat" || o.kind === "voice_call" || o.kind === "callback" ? (
                        <span className={cn("inline-flex items-center gap-1 font-medium", o.staffLive ? "text-ok" : "text-muted")}>
                          <span className={cn("size-1.5 rounded-full", o.staffLive ? "bg-ok" : "bg-faint")} />
                          {o.staffLive ? `${o.staffLive} online now` : "Leave a message"}
                        </span>
                      ) : null}
                      {!o.openNow && o.hours && <span className="text-muted">Opens {o.hours}</span>}
                      {o.kind !== "email" && o.kind !== "chat" && <span className="text-faint">reply {sla(o.slaMinutes)}</span>}
                    </>
                  )}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      {options.length === 0 && <p className="rounded-2xl border border-dashed border-line p-6 text-center text-[14px] text-muted">No contact options are switched on yet.</p>}

      {requests.length > 0 && (
        <div className="mt-8">
          <h3 className="font-display text-lg font-bold">Your requests</h3>
          <ul className="mt-2 divide-y divide-line rounded-2xl border border-line bg-white">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 p-3.5 text-[13.5px]">
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">{r.label}</span>
                  <span className="block text-[12px] text-muted">
                    #{r.id}{r.staff_name ? ` · with ${r.staff_name}` : ""}{r.preferred_at ? ` · for ${new Date(r.preferred_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}` : ""}{r.resolution ? ` · ${r.resolution}` : ""}
                  </span>
                </span>
                <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold", STATUS[r.status]?.cls)}>{STATUS[r.status]?.label}</span>
                {(r.status === "requested" || r.status === "assigned") && (
                  <button type="button" className="text-[12px] font-semibold text-muted hover:text-sale" onClick={async () => { await cancelMyRequestAction(r.id); router.refresh(); }}>Cancel</button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {active?.kind === "chat" && <ChatDrawer open onClose={close} topic={active.topic} context={active.label} />}
      {active?.kind === "callback" && <CallbackDrawer open onClose={close} topic={active.topic} context={active.label} />}
      {active && ["request_form", "meeting", "video_call"].includes(active.kind) && <RequestDrawer option={active} signedIn={signedIn} onClose={close} onDone={() => router.refresh()} />}
    </section>
  );
}

function RequestDrawer({ option, signedIn, onClose, onDone }: { option: ContactOption; signedIn: boolean; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [mode, setMode] = useState("online");
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const values: Record<string, string> = {};
    for (const f of option.fields) values[f.key] = String(fd.get(f.key) ?? "");
    setBusy(true);
    setError(null);
    const r = await submitRequestAction(option.key, values, { name: String(fd.get("__name") ?? ""), phone: String(fd.get("__phone") ?? "") });
    setBusy(false);
    if (r.ok) {
      setDone(r.message ?? "Request received.");
      onDone();
    } else setError(r.error ?? "Please check the form.");
  };
  return (
    <Sheet open onClose={onClose} title={option.label}>
      {done ? (
        <div className="p-6 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-ok/10 text-ok"><CheckCircle2 className="size-7" /></span>
          <p className="mt-4 font-display text-xl font-bold">You&apos;re all set</p>
          <p className="mt-1 text-[14px] text-muted">{done}</p>
          <button type="button" onClick={onClose} className="mt-5 h-11 rounded-full bg-ink px-6 text-[14px] font-semibold text-white">Close</button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3 p-5">
          {option.blurb && <p className="text-[14px] text-muted">{option.blurb}</p>}
          {!signedIn && (
            <label className="block text-[12px] font-semibold uppercase tracking-wider text-muted">Your name<input name="__name" required className={field} autoComplete="name" /></label>
          )}
          <label className="block text-[12px] font-semibold uppercase tracking-wider text-muted">Phone<input name="__phone" required inputMode="tel" autoComplete="tel" className={field} /></label>
          {option.fields.map((f) => {
            if (f.key === "city" && option.kind === "meeting" && mode !== "in_person") return null;
            return (
              <label key={f.key} className="block text-[12px] font-semibold uppercase tracking-wider text-muted">
                {f.label}
                {f.type === "textarea" ? (
                  <textarea name={f.key} required={f.required} rows={3} className="mt-1 w-full rounded-xl border border-line px-3 py-2.5 text-[14px] normal-case tracking-normal outline-none focus:border-brand" />
                ) : f.type === "select" ? (
                  <select name={f.key} required={f.required} defaultValue="" onChange={f.key === "mode" ? (e) => setMode(e.target.value) : undefined} className={cn(field, "normal-case tracking-normal")}>
                    <option value="" disabled>Choose…</option>
                    {(f.options ?? []).map((o) => (
                      <option key={o} value={o}>{o === "in_person" ? "In person" : o === "online" ? "Online" : o}</option>
                    ))}
                  </select>
                ) : (
                  <input name={f.key} required={f.required} type={f.type === "datetime" ? "datetime-local" : "text"} className={cn(field, "normal-case tracking-normal")} />
                )}
              </label>
            );
          })}
          {option.hours && <p className="text-[12px] text-muted">Our team works {option.hours} (India time).</p>}
          {error && <p className="text-[13px] font-medium text-sale">{error}</p>}
          <button type="submit" disabled={busy} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand text-[15px] font-semibold text-white shadow-glow hover:bg-brand-600 disabled:opacity-60">
            {busy && <Loader2 className="size-4 animate-spin" />} Send request
          </button>
        </form>
      )}
    </Sheet>
  );
}
