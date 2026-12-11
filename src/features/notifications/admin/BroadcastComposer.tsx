"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Bell, CalendarClock, Loader2, Send, Users } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import { AUDIENCE_ROLES, type Channel } from "../types";
import { TOPIC_META } from "../components/topicMeta";
import { broadcastAction, previewAudienceAction, type BroadcastIntent, type BroadcastPayload } from "./actions";

export type ComposerInitial = Partial<BroadcastPayload> & { id?: number };
type Topic = { topic: string; label: string };

const ACTIVITY: { value: string; label: string }[] = [
  { value: "any", label: "Anyone" },
  { value: "within:7", label: "Signed in during the last 7 days" },
  { value: "within:30", label: "Signed in during the last 30 days" },
  { value: "inactive:30", label: "Not signed in for 30 days (win-back)" },
  { value: "inactive:90", label: "Not signed in for 90 days (win-back)" },
];
const field = "h-10 w-full rounded-xl border border-line bg-white px-3 text-[14px] outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10";

/** Broadcast composer: message, segment (user type / plan / state / last active), live audience count, schedule, test-send. */
export function BroadcastComposer({ topics, options, ready, initial }: { topics: Topic[]; options: { states: string[]; plans: string[] }; ready: Record<Channel, boolean>; initial?: ComposerInitial }) {
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [id, setId] = useState<number | undefined>(initial?.id);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [link, setLink] = useState(initial?.link ?? "");
  const [topic, setTopic] = useState(initial?.topic ?? "offers");
  const [importance, setImportance] = useState<"normal" | "high">(initial?.importance ?? "normal");
  const [channels, setChannels] = useState<string[]>(initial?.channels ?? ["push"]);
  const [roles, setRoles] = useState<string[]>(initial?.segment?.roles ?? ["customer"]);
  const [plans, setPlans] = useState<string[]>(initial?.segment?.plans ?? []);
  const [states, setStates] = useState<string[]>(initial?.segment?.states ?? []);
  const [stateQ, setStateQ] = useState("");
  const [activity, setActivity] = useState(initial?.segment?.activeWithinDays ? `within:${initial.segment.activeWithinDays}` : initial?.segment?.inactiveDays ? `inactive:${initial.segment.inactiveDays}` : "any");
  const [when, setWhen] = useState(initial?.scheduled_at ? initial.scheduled_at.replace(" ", "T").slice(0, 16) : "");
  const [armed, setArmed] = useState(false);
  const [count, setCount] = useState<{ total: number; byRole: Record<string, number> } | null>(null);
  const [counting, setCounting] = useState(false);

  const segment = useMemo(() => {
    const [kind, n] = activity.split(":");
    return { roles, plans, states, activeWithinDays: kind === "within" ? Number(n) : undefined, inactiveDays: kind === "inactive" ? Number(n) : undefined };
  }, [roles, plans, states, activity]);

  // Live audience count (debounced).
  const seq = useRef(0);
  useEffect(() => {
    if (!roles.length) { setCount({ total: 0, byRole: {} }); return; }
    const mine = ++seq.current;
    setCounting(true);
    const h = setTimeout(async () => {
      try {
        const r = await previewAudienceAction(segment);
        if (mine === seq.current) setCount(r);
      } finally {
        if (mine === seq.current) setCounting(false);
      }
    }, 350);
    return () => clearTimeout(h);
  }, [segment, roles.length]);
  useEffect(() => setArmed(false), [title, body, segment, channels]);

  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const payload = (): BroadcastPayload => ({ title, body, link, topic, importance, channels, segment, scheduled_at: when || undefined });
  const run = (intent: BroadcastIntent) =>
    start(async () => {
      const r = await broadcastAction(intent, payload(), id);
      if (r.id) setId(r.id);
      toast({ kind: r.ok ? "success" : "error", title: r.message });
      setArmed(false);
    });

  const shownStates = options.states.filter((s) => !stateQ || s.toLowerCase().includes(stateQ.toLowerCase()));
  const meta = TOPIC_META[topic] ?? TOPIC_META.general!;
  const Icon = meta.icon;

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_340px]" data-testid="broadcast-composer">
      <div className="space-y-5">
        <section className="rounded-2xl border border-line bg-white p-4 sm:p-5">
          <h3 className="text-sm font-semibold">1 · Write the message</h3>
          <div className="mt-3 grid gap-3">
            <label className="block text-[13px] font-medium">Title
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder="Diwali sale starts tonight" className={cn(field, "mt-1")} data-testid="bc-title" />
            </label>
            <label className="block text-[13px] font-medium">Message <span className="font-normal text-faint">({body.length}/500)</span>
              <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={500} rows={3} placeholder="Up to 40% off across Sky Brand. Tap to see the deals." className={cn(field, "mt-1 h-auto py-2")} data-testid="bc-body" />
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-[13px] font-medium sm:col-span-1">Opens
                <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="/shop/deals" className={cn(field, "mt-1")} />
              </label>
              <label className="block text-[13px] font-medium">Topic
                <select value={topic} onChange={(e) => setTopic(e.target.value)} className={cn(field, "mt-1")}>
                  {topics.map((t) => <option key={t.topic} value={t.topic}>{t.label}</option>)}
                </select>
              </label>
              <label className="block text-[13px] font-medium">Importance
                <select value={importance} onChange={(e) => setImportance(e.target.value as "normal" | "high")} className={cn(field, "mt-1")}>
                  <option value="normal">Normal (respects quiet hours &amp; digests)</option>
                  <option value="high">Urgent (ignores quiet hours)</option>
                </select>
              </label>
            </div>
            <fieldset>
              <legend className="text-[13px] font-medium">Also send by <span className="font-normal text-faint">(everyone gets it in their inbox)</span></legend>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {(["push", "email", "whatsapp", "sms"] as Channel[]).map((c) => {
                  const off = (c === "whatsapp" || c === "sms") && !ready[c];
                  const on = channels.includes(c);
                  return (
                    <label key={c} className={cn("inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-[13px] font-semibold transition", on ? "border-ink bg-ink text-white" : "border-line bg-white", off && "cursor-not-allowed opacity-45")}>
                      <input type="checkbox" className="sr-only" checked={on} disabled={off} onChange={() => toggle(channels, setChannels, c)} />
                      {c === "push" ? "Phone push" : c === "email" ? "E-mail" : c === "whatsapp" ? "WhatsApp" : "SMS"}
                      {off && <span className="text-[10px] font-medium">not connected</span>}
                      {c === "email" && !ready.email && <span className="text-[10px] font-medium opacity-70">provider off</span>}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-white p-4 sm:p-5">
          <h3 className="text-sm font-semibold">2 · Choose who gets it</h3>
          <fieldset className="mt-3">
            <legend className="text-[13px] font-medium">Groups</legend>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {AUDIENCE_ROLES.map((r) => (
                <label key={r.role} className={cn("inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-[13px] font-semibold transition", roles.includes(r.role) ? "border-brand bg-brand-50 text-brand" : "border-line bg-white")}>
                  <input type="checkbox" className="sr-only" checked={roles.includes(r.role)} onChange={() => toggle(roles, setRoles, r.role)} />
                  {r.label}
                  {count && roles.includes(r.role) && <span className="rounded-full bg-white/70 px-1.5 text-[11px] tabular-nums">{(count.byRole[r.role] ?? 0).toLocaleString("en-IN")}</span>}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <fieldset>
              <legend className="text-[13px] font-medium">Plan <span className="font-normal text-faint">(optional — Engine, retail &amp; franchise plans)</span></legend>
              <div className="mt-1.5 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                {options.plans.map((p) => (
                  <button type="button" key={p} aria-pressed={plans.includes(p)} onClick={() => toggle(plans, setPlans, p)} className={cn("h-8 rounded-full px-3 text-[12.5px] font-semibold capitalize transition", plans.includes(p) ? "bg-ink text-white" : "bg-mist text-ink/80 hover:bg-mist-2")}>{p}</button>
                ))}
                {!options.plans.length && <p className="text-[12.5px] text-muted">No plans found yet.</p>}
              </div>
            </fieldset>
            <fieldset>
              <legend className="text-[13px] font-medium">Last active</legend>
              <select value={activity} onChange={(e) => setActivity(e.target.value)} className={cn(field, "mt-1.5")}>
                {ACTIVITY.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
              </select>
              <p className="mt-1 text-[12px] text-muted">Customers and B2B sellers have no sign-in record yet, so “signed in within” skips them.</p>
            </fieldset>
          </div>
          <fieldset className="mt-4">
            <legend className="text-[13px] font-medium">State <span className="font-normal text-faint">(optional{states.length ? ` · ${states.length} picked` : ""})</span></legend>
            <input value={stateQ} onChange={(e) => setStateQ(e.target.value)} placeholder="Search states…" className={cn(field, "mt-1.5 h-9 max-w-xs")} />
            <div className="mt-2 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
              {shownStates.map((s) => (
                <button type="button" key={s} aria-pressed={states.includes(s)} onClick={() => toggle(states, setStates, s)} className={cn("h-8 rounded-full px-3 text-[12.5px] font-semibold transition", states.includes(s) ? "bg-ink text-white" : "bg-mist text-ink/80 hover:bg-mist-2")}>{s}</button>
              ))}
            </div>
          </fieldset>
        </section>

        <section className="rounded-2xl border border-line bg-white p-4 sm:p-5">
          <h3 className="text-sm font-semibold">3 · Send</h3>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="block text-[13px] font-medium">Schedule for <span className="font-normal text-faint">(optional)</span>
              <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className={cn(field, "mt-1 w-auto")} />
            </label>
            <button type="button" disabled={pending} onClick={() => run("test")} className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink disabled:opacity-60" data-testid="bc-test">
              <Bell className="size-4" /> Send a test to me
            </button>
            <button type="button" disabled={pending} onClick={() => run("draft")} className="inline-flex h-10 items-center rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink disabled:opacity-60">Save draft</button>
            {when ? (
              <button type="button" disabled={pending || !count?.total} onClick={() => run("schedule")} className="inline-flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-[13px] font-semibold text-white hover:bg-night-3 disabled:opacity-60" data-testid="bc-schedule">
                <CalendarClock className="size-4" /> Schedule for {count?.total ?? 0} people
              </button>
            ) : (
              <button
                type="button"
                disabled={pending || !count?.total || !title.trim()}
                onClick={() => (armed ? run("send") : setArmed(true))}
                className={cn("inline-flex h-10 items-center gap-2 rounded-full px-5 text-[13px] font-semibold text-white transition disabled:opacity-50", armed ? "bg-sale" : "bg-brand hover:bg-brand-600")}
                data-testid="bc-send"
              >
                {pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                {armed ? `Click again to send to ${count?.total.toLocaleString("en-IN")} people` : "Send now"}
              </button>
            )}
          </div>
        </section>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-2xl border border-line bg-white p-4">
          <p className="flex items-center gap-2 text-sm font-semibold"><Users className="size-4 text-brand" /> Audience</p>
          <p className="mt-2 font-display text-4xl font-bold tabular-nums" data-testid="bc-count">{counting && !count ? "…" : (count?.total ?? 0).toLocaleString("en-IN")}</p>
          <p className="text-[12.5px] text-muted">{counting ? "Counting…" : "people will receive this in their inbox"}{channels.length ? ` + ${channels.join(", ")} where they allow it` : ""}.</p>
        </div>
        <div className="rounded-2xl border border-line bg-mist/60 p-4">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-faint">Preview</p>
          <div className="flex gap-3 rounded-xl border border-line bg-white p-3">
            <span className={cn("grid size-9 shrink-0 place-items-center rounded-full", meta.tint)}><Icon className="size-[18px]" /></span>
            <div className="min-w-0">
              <p className="text-[14px] font-bold leading-snug">{title || "Your title appears here"}</p>
              <p className="mt-0.5 line-clamp-3 text-[13px] text-muted">{body || "Your message appears here."}</p>
              <p className="mt-1 text-[11.5px] text-faint">just now · {meta.label}</p>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
