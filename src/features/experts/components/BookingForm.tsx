"use client";

import { startTransition, useActionState, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarClock, CheckCircle2, Gift, Loader2 } from "lucide-react";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { useToast } from "@/components/ui/Toast";
import { Input, Textarea } from "@/components/ui/Form";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { bookExpertAction } from "../actions";
import { platformLabel, type ExpertActionResult, type ExpertPlatform, type FreeSessionStatus } from "../types";
import { PlatformIcon } from "./PlatformIcon";

const DURATIONS = [30, 60, 90] as const;

/** "YYYY-MM-DDTHH:mm" for <input type=datetime-local>, in IST, `hours` from now (rounded up to the half hour). */
function istLocal(hoursAhead: number) {
  const t = new Date(Date.now() + hoursAhead * 3_600_000 + 5.5 * 3_600_000);
  t.setUTCMinutes(t.getUTCMinutes() <= 30 ? 30 : 60, 0, 0);
  return t.toISOString().slice(0, 16);
}

export function BookingForm({
  slug,
  expertName,
  platforms,
  free,
  freeOffered,
}: {
  slug: string;
  expertName: string;
  platforms: ExpertPlatform[];
  free: FreeSessionStatus;
  freeOffered: boolean;
}) {
  const { toast } = useToast();
  const [platform, setPlatform] = useState(platforms[0]?.platform ?? "zoom");
  const [duration, setDuration] = useState<number>(60);
  const canFree = freeOffered && free.eligible;
  const [useFree, setUseFree] = useState(canFree);
  const [booked, setBooked] = useState<string | null>(null);

  const [, act, pending] = useActionState(async (prev: ExpertActionResult, fd: FormData) => {
    const r = await bookExpertAction(prev, fd);
    if (r) {
      toast({ kind: r.ok ? "success" : "error", title: r.message });
      if (r.ok) setBooked(r.message);
    }
    return r;
  }, undefined);

  const rate = platforms.find((p) => p.platform === platform)?.price_per_hour ?? 0;
  const freeApplies = useFree && canFree && duration <= 60;
  const total = freeApplies ? 0 : Math.round((rate * duration) / 60);
  const min = useMemo(() => istLocal(2), []);

  if (booked)
    return (
      <div className="rounded-3xl border border-ok/30 bg-ok/5 p-6 text-center">
        <CheckCircle2 className="mx-auto size-10 text-ok" />
        <p className="mt-3 font-display text-xl font-bold">{booked}</p>
        <p className="mt-1 text-[14px] text-muted">You&apos;ll get the {platformLabel(platform).toLowerCase()} details once it&apos;s confirmed.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/experts/bookings" className="inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-white hover:bg-night-3">
            See my sessions
          </Link>
          <button type="button" onClick={() => setBooked(null)} className="inline-flex h-11 items-center rounded-full border border-line bg-white px-5 text-sm font-semibold hover:border-ink">
            Book another
          </button>
        </div>
      </div>
    );

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        fd.set("use_free", freeApplies ? "1" : "0");
        startTransition(() => act(fd));
      }}
    >
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="platform" value={platform} />
      <input type="hidden" name="duration_min" value={duration} />

      <fieldset>
        <legend className="mb-2.5 text-[13px] font-semibold text-ink">1 · How would you like to meet?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {platforms.map((p) => {
            const on = p.platform === platform;
            return (
              <button
                key={p.platform}
                type="button"
                onClick={() => setPlatform(p.platform)}
                aria-pressed={on}
                className={cn(
                  "flex items-start gap-3 rounded-2xl border p-3 text-left transition-all active:scale-[0.98]",
                  on ? "border-brand bg-brand-50 ring-4 ring-brand/10" : "border-line bg-white hover:border-ink/30",
                )}
              >
                <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl transition", on ? "bg-brand text-white" : "bg-mist text-ink")}>
                  <PlatformIcon platform={p.platform} className="size-5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[14px] font-semibold">{platformLabel(p.platform)}</span>
                  <span className="block font-display text-[15px] font-bold text-brand">{formatINR(p.price_per_hour)}/hr</span>
                  {p.details && <span className="line-clamp-2 block text-[12px] text-muted">{p.details}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <legend className="mb-2.5 text-[13px] font-semibold text-ink">2 · When? (IST, 9 AM – 9 PM)</legend>
        <Input type="datetime-local" name="scheduled_at" required min={min} defaultValue={min} aria-label="Date and time" />
        <div className="flex h-11 rounded-xl border border-line bg-mist p-1" role="radiogroup" aria-label="Duration">
          {DURATIONS.map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={duration === d}
              onClick={() => setDuration(d)}
              className={cn("rounded-lg px-3 text-[13px] font-semibold transition", duration === d ? "bg-white text-ink shadow-card" : "text-muted hover:text-ink")}
            >
              {d} min
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="mb-2.5 text-[13px] font-semibold text-ink">3 · What do you need help with?</legend>
        <Input name="topic" required minLength={3} maxLength={200} placeholder="e.g. GST registration for my home bakery" aria-label="Topic" />
        <Textarea name="notes" maxLength={1000} placeholder={`Anything ${expertName.split(" ")[0]} should know before the session (optional)`} aria-label="Notes" />
        <Input name="phone" type="tel" inputMode="tel" maxLength={20} placeholder="Phone for the session (optional)" aria-label="Phone" />
      </fieldset>

      {canFree && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-ok/10 to-glow/10 p-4 ring-1 ring-ok/20">
          <div className="flex gap-3">
            <Gift className="mt-0.5 size-5 shrink-0 text-ok" />
            <div>
              <p className="text-[14px] font-semibold">Your first session is free</p>
              <p className="text-[12px] text-muted">
                {free.daysLeft > 0 ? `${free.daysLeft} day${free.daysLeft === 1 ? "" : "s"} left to use it` : "Last day to use it"} · up to 60 minutes
                {useFree && duration > 60 ? " — choose 30 or 60 min to use it" : ""}
              </p>
            </div>
          </div>
          <LiquidToggle checked={useFree} onChange={setUseFree} label="Use my free first session" className="[--lq-checked:var(--color-ok)]" />
        </div>
      )}

      <div className="flex items-center justify-between gap-3 rounded-2xl bg-ink p-3 pl-5 text-white shadow-lift">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-white/55">
            {duration} min · {platformLabel(platform)}
          </p>
          <p className="font-display text-xl font-bold">
            {freeApplies ? (
              <>
                Free <span className="ml-1 text-[13px] font-normal text-white/50 line-through">{formatINR(Math.round((rate * duration) / 60))}</span>
              </>
            ) : (
              formatINR(total)
            )}
          </p>
        </div>
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-sm font-semibold shadow-glow transition hover:bg-brand-600 active:scale-[0.97] disabled:opacity-60"
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : <CalendarClock className="size-4" />} Book my session
        </button>
      </div>
      <p className="text-center text-[12px] text-faint">Pay after the expert confirms. Free cancellation until the session starts.</p>
    </form>
  );
}
