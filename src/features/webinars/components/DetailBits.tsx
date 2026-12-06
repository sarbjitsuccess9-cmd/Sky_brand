"use client";

import { useActionState, useEffect, useState } from "react";
import { Check, Copy, Share2, Star } from "lucide-react";
import { Field, Textarea } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import { feedbackAction } from "../actions";
import { dateShort, timeShort, tzAbbr } from "../time";
import { utc, type WebinarActionResult } from "../types";

/** Same moment in the zones people ask about, plus the viewer's own. */
export function TimezoneConverter({ startsAt, endsAt, eventTz }: { startsAt: string; endsAt: string; eventTz: string }) {
  const [mine, setMine] = useState<string | null>(null);
  useEffect(() => {
    try {
      setMine(Intl.DateTimeFormat().resolvedOptions().timeZone);
    } catch {}
  }, []);
  const s = utc(startsAt);
  const e = utc(endsAt);
  const zones: [string, string][] = [
    ...(mine ? ([[mine, "Your time"]] as [string, string][]) : []),
    ["Asia/Kolkata", "India"],
    ["Asia/Dubai", "Dubai"],
    ["Asia/Singapore", "Singapore"],
    ["Europe/London", "London"],
    ["America/New_York", "New York"],
    ["America/Los_Angeles", "San Francisco"],
    ["Australia/Sydney", "Sydney"],
  ];
  const seen = new Set<string>();
  const rows = zones.filter(([z]) => (seen.has(z) ? false : (seen.add(z), true)));
  if (!seen.has(eventTz)) rows.splice(1, 0, [eventTz, "Event local time"]);
  return (
    <div className="overflow-hidden rounded-2xl border border-line" suppressHydrationWarning>
      {rows.map(([z, label], i) => (
        <div key={z} className={cn("flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]", i % 2 ? "bg-white" : "bg-mist/60", i === 0 && mine && "bg-brand-50")}>
          <span className="font-medium">{label}</span>
          <span className="text-right tabular-nums text-muted">
            {dateShort(s, z)}, {timeShort(s, z)} – {timeShort(e, z)} <span className="text-[11px]">{tzAbbr(s, z)}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

export function ShareButtons({ title, path }: { title: string; path: string }) {
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(typeof navigator !== "undefined" && "share" in navigator), []);
  const url = () => `${window.location.origin}${path}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };
  return (
    <div className="flex flex-wrap gap-2">
      {canShare && (
        <button onClick={() => navigator.share({ title, url: url() }).catch(() => {})} className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-4 text-[13px] font-semibold text-white"><Share2 className="size-4" /> Share</button>
      )}
      <button onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`${title} ${url()}`)}`, "_blank", "noopener")} className="inline-flex h-10 items-center rounded-full border border-line px-4 text-[13px] font-semibold hover:border-ink">WhatsApp</button>
      <button onClick={copy} className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-[13px] font-semibold hover:border-ink">{copied ? <Check className="size-4 text-ok" /> : <Copy className="size-4" />} {copied ? "Copied" : "Copy link"}</button>
    </div>
  );
}

export function FeedbackForm({ token, rating, feedback }: { token: string; rating: number | null; feedback: string | null }) {
  const { toast } = useToast();
  const [stars, setStars] = useState(rating ?? 0);
  const [done, setDone] = useState(rating !== null);
  const [, act, pending] = useActionState(async (p: WebinarActionResult, fd: FormData) => {
    const r = await feedbackAction(p, fd);
    if (r) {
      toast({ kind: r.ok ? "success" : "error", title: r.message });
      if (r.ok) setDone(true);
    }
    return r;
  }, undefined);
  if (done) return <p className="rounded-2xl bg-ok/10 p-4 text-[14px] text-ok">Thanks for your {stars}-star feedback{feedback ? `: “${feedback}”` : ""}.</p>;
  return (
    <form action={act} className="space-y-3 rounded-2xl border border-line bg-white p-5">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="rating" value={stars} />
      <p className="font-display text-lg font-bold">How was it?</p>
      <div className="flex gap-1" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setStars(n)} className="grid size-11 place-items-center rounded-full transition active:scale-90">
            <Star className={cn("size-7 transition", n <= stars ? "fill-gold text-gold" : "text-line")} />
          </button>
        ))}
      </div>
      <Field label="Tell us more (optional)"><Textarea name="feedback" maxLength={1000} placeholder="What worked? What should we cover next?" /></Field>
      <button disabled={pending || !stars} className="h-11 rounded-full bg-ink px-6 text-sm font-semibold text-white disabled:opacity-50">{pending ? "Sending…" : "Send feedback"}</button>
    </form>
  );
}

export function PrintButton() {
  return (
    <button onClick={() => window.print()} className="h-11 rounded-full bg-ink px-6 text-sm font-semibold text-white print:hidden">
      Print or save as PDF
    </button>
  );
}
