"use client";

import { useActionState, useState } from "react";
import { Loader2, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { saveMyPrefsAction, type PrefsResult } from "../actions";
import { CHANNELS, CHANNEL_LABEL, type Channel } from "../types";
import { topicMeta } from "./topicMeta";
import { inboxTheme, type InboxTone } from "./theme";

export type PrefTopic = { topic: string; label: string; description: string; locked: boolean; defaults: Record<Channel, boolean> };
export type PrefValues = { overrides: Record<string, boolean>; quiet_start: string; quiet_end: string; digest: "off" | "daily" | "weekly" };

/** Channel × topic matrix + quiet hours + digest. Used on every panel's notifications page (Settings tab). */
export function PrefsPanel({ topics, values, tone, connected }: { topics: PrefTopic[]; values: PrefValues; tone: InboxTone; connected: Record<Channel, boolean> }) {
  const t = inboxTheme(tone);
  const [matrix, setMatrix] = useState<Record<string, boolean>>(() => {
    const m: Record<string, boolean> = {};
    for (const tp of topics) for (const c of CHANNELS) m[`${tp.topic}|${c}`] = values.overrides[`${tp.topic}|${c}`] ?? tp.defaults[c];
    return m;
  });
  const [res, action, pending] = useActionState<PrefsResult, FormData>(saveMyPrefsAction, undefined);
  const set = (k: string, v: boolean) => setMatrix((p) => ({ ...p, [k]: v }));
  const channels = CHANNELS;

  return (
    <form action={action} className="space-y-6" data-testid="notification-prefs">
      <input type="hidden" name="matrix" value={JSON.stringify(matrix)} />
      <div className={cn("overflow-hidden", t.card)}>
        <div className={cn("hidden items-center gap-3 border-b px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-wider md:grid md:grid-cols-[1fr_repeat(4,92px)]", t.hair, t.faint)}>
          <span>What to tell me about</span>
          {channels.map((c) => <span key={c} className="text-center">{c === "push" ? "Push" : c === "email" ? "E-mail" : c === "whatsapp" ? "WhatsApp" : "SMS"}</span>)}
        </div>
        <ul>
          {topics.map((tp) => {
            const Icon = topicMeta(tp.topic).icon;
            return (
              <li key={tp.topic} className={cn("grid gap-3 border-b px-4 py-3.5 last:border-b-0 md:grid-cols-[1fr_repeat(4,92px)] md:items-center", t.hair)}>
                <div className="flex min-w-0 items-start gap-3">
                  <span className={cn("mt-0.5 grid size-9 shrink-0 place-items-center rounded-full", topicMeta(tp.topic).tint)}><Icon className="size-[18px]" /></span>
                  <div className="min-w-0">
                    <p className={cn("flex items-center gap-1.5 text-[14px] font-semibold", t.strong)}>{tp.label}{tp.locked && <Lock className="size-3 opacity-60" aria-label="Always on" />}</p>
                    <p className={cn("text-[12.5px]", t.muted)}>{tp.description}</p>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-2 md:contents">
                  {channels.map((c) => {
                    const off = !connected[c] && (c === "whatsapp" || c === "sms");
                    const k = `${tp.topic}|${c}`;
                    return (
                      <label key={c} className={cn("flex flex-col items-center gap-1 md:justify-self-center", off && "opacity-45")}>
                        <span className={cn("text-[10.5px] font-semibold uppercase tracking-wide md:hidden", t.faint)}>{c === "push" ? "Push" : c === "email" ? "E-mail" : c === "whatsapp" ? "WhatsApp" : "SMS"}</span>
                        <Switch checked={!!matrix[k]} disabled={off || (tp.locked && c !== "whatsapp" && c !== "sms")} onChange={(v) => set(k, v)} label={`${tp.label} — ${CHANNEL_LABEL[c]}`} dark={tone === "dark"} />
                        {off && <span className={cn("text-[10px]", t.faint)}>Soon</span>}
                      </label>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
        <p className={cn("border-t px-4 py-3 text-[12.5px]", t.hair, t.muted)}>Everything also lands in your inbox here. Account &amp; security messages are always on. WhatsApp and SMS will switch on when those services are connected.</p>
      </div>

      <div className={cn("grid gap-5 p-5 sm:grid-cols-2", t.card)}>
        <fieldset>
          <legend className={cn("text-[14px] font-semibold", t.strong)}>Quiet hours</legend>
          <p className={cn("mb-3 text-[12.5px]", t.muted)}>No phone pushes in this window (India time). Urgent alerts still come through, and everything waits for you in the inbox.</p>
          <div className="flex items-center gap-2">
            <input type="time" name="quiet_start" defaultValue={values.quiet_start} aria-label="Quiet hours start" className={t.input} />
            <span className={t.muted}>to</span>
            <input type="time" name="quiet_end" defaultValue={values.quiet_end} aria-label="Quiet hours end" className={t.input} />
          </div>
        </fieldset>
        <fieldset>
          <legend className={cn("text-[14px] font-semibold", t.strong)}>E-mail digest</legend>
          <p className={cn("mb-3 text-[12.5px]", t.muted)}>Prefer fewer e-mails? Get one summary instead of one e-mail per update.</p>
          <select name="digest" defaultValue={values.digest} className={t.input} aria-label="E-mail digest">
            <option value="off">Send each e-mail straight away</option>
            <option value="daily">One summary a day</option>
            <option value="weekly">One summary a week</option>
          </select>
        </fieldset>
      </div>

      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={t.btn}>
          {pending && <Loader2 className="size-4 animate-spin" />} Save settings
        </button>
        {res && <p role="status" className={cn("text-[13px] font-medium", res.ok ? "text-ok" : "text-sale")}>{res.message}</p>}
      </div>
    </form>
  );
}

function Switch({ checked, disabled, onChange, label, dark }: { checked: boolean; disabled?: boolean; onChange: (v: boolean) => void; label: string; dark: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-6 w-10 shrink-0 rounded-full transition disabled:cursor-not-allowed motion-reduce:transition-none",
        checked ? "bg-brand" : dark ? "bg-white/20" : "bg-mist-2",
        disabled && checked && "opacity-60",
      )}
    >
      <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all motion-reduce:transition-none", checked ? "left-[18px]" : "left-0.5")} />
    </button>
  );
}
