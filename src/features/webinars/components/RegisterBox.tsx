"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { CalendarPlus, CheckCircle2, Clock, Download, Loader2, Minus, Plus, Ticket, Video, Award } from "lucide-react";
import { Input, Field } from "@/components/ui/Form";
import { Sheet } from "@/components/ui/Interactive";
import { useToast } from "@/components/ui/Toast";
import { PayButton } from "@/features/payments/components/PayButton";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { cancelRegistrationAction, registerAction } from "../actions";
import type { WebinarActionResult } from "../types";

export type BoxWebinar = { id: number; slug: string; title: string; price: number; mode: string; full: boolean; waitlist: boolean; ended: boolean; live: boolean; startsSoon: boolean; hasJoin: boolean; certificate: boolean; seatsLeft: number | null; googleUrl: string };
export type BoxReg = { id: number; token: string; status: "registered" | "waitlist"; pay_status: "free" | "pending" | "paid"; guests: number; amount: number; attended: boolean; certificate_no: string | null; name: string };
export type BoxMember = { name: string; email: string; phone: string; loggedIn: boolean } | null;

function Ticketcard({ w, reg }: { w: BoxWebinar; reg: BoxReg }) {
  const router = useRouter();
  const { toast } = useToast();
  const [cancelling, setCancelling] = useState(false);
  const [, cancelAct, pending] = useActionState(async (p: WebinarActionResult, fd: FormData) => {
    const r = await cancelRegistrationAction(p, fd);
    if (r) {
      toast({ kind: r.ok ? "success" : "error", title: r.message });
      if (r.ok) router.replace(`/webinars/${w.slug}`);
      router.refresh();
    }
    return r;
  }, undefined);
  const waiting = reg.status === "waitlist";
  return (
    <div className="space-y-4">
      <div className={cn("rounded-2xl p-4", waiting ? "bg-warn/10" : "bg-ok/10")}>
        <p className={cn("flex items-center gap-2 font-display text-lg font-bold", waiting ? "text-warn" : "text-ok")}>
          {waiting ? <Clock className="size-5" /> : <CheckCircle2 className="size-5" />}
          {waiting ? "You're on the waiting list" : reg.attended ? "You attended. Thank you!" : "You're registered"}
        </p>
        <p className="mt-1 text-[13px] text-ink/70">
          {reg.name}
          {reg.guests > 0 && ` + ${reg.guests} guest${reg.guests > 1 ? "s" : ""}`}
          {waiting && ". We'll email you the moment a seat opens."}
        </p>
      </div>
      {!waiting && reg.pay_status === "pending" && (
        <div className="rounded-2xl border border-gold/40 bg-gold/10 p-4">
          <p className="text-[13px] font-semibold">Your seat is held. Pay {formatINR(reg.amount)} to confirm it.</p>
          <p className="mt-0.5 text-[12px] text-muted">No online payment set up? We'll call you to collect it.</p>
          <PayButton className="mt-3 w-full" input={{ purpose: "webinar", refId: String(reg.id), amount: reg.amount, gstPercent: 0, description: w.title }} label={`Pay ${formatINR(reg.amount)}`} />
        </div>
      )}
      {!waiting && w.mode !== "offline" && w.hasJoin && !w.ended && (
        <a href={`/webinars/${w.slug}/join?t=${reg.token}`} className={cn("flex h-12 items-center justify-center gap-2 rounded-full text-[15px] font-semibold", w.live || w.startsSoon ? "bg-brand text-white shadow-glow" : "border border-line")}>
          <Video className="size-5" /> {w.live ? "Join now" : w.startsSoon ? "Join (opens soon)" : "Your join link"}
        </a>
      )}
      <div className="grid grid-cols-2 gap-2">
        <a href={`/webinars/${w.slug}/ics?t=${reg.token}`} download className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-line text-[13px] font-semibold hover:border-ink"><Download className="size-4" /> Add (.ics)</a>
        <a href={w.googleUrl} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-line text-[13px] font-semibold hover:border-ink"><CalendarPlus className="size-4" /> Google</a>
      </div>
      {reg.attended && w.certificate && (
        <Link href={`/webinars/${w.slug}/certificate?t=${reg.token}`} className="flex h-11 items-center justify-center gap-2 rounded-full bg-ink text-[13px] font-semibold text-white"><Award className="size-4" /> Certificate of attendance</Link>
      )}
      <p className="text-center text-[12px] text-muted">Bookmark this page. Your private ticket link was also emailed.</p>
      {!w.ended && (
        <form action={cancelAct} className="text-center">
          <input type="hidden" name="token" value={reg.token} />
          {cancelling ? (
            <span className="inline-flex items-center gap-2 text-[13px]">
              Cancel this registration?
              <button disabled={pending} className="font-semibold text-sale underline">{pending ? <Loader2 className="size-4 animate-spin" /> : "Yes, cancel"}</button>
              <button type="button" onClick={() => setCancelling(false)} className="text-muted underline">Keep</button>
            </span>
          ) : (
            <button type="button" onClick={() => setCancelling(true)} className="text-[12px] text-muted underline">Can't make it? Cancel</button>
          )}
        </form>
      )}
    </div>
  );
}

function RegisterForm({ w, member }: { w: BoxWebinar; member: BoxMember }) {
  const router = useRouter();
  const { toast } = useToast();
  const [guests, setGuests] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLFormElement>(null);
  const [, act, pending] = useActionState(async (p: WebinarActionResult, fd: FormData) => {
    const r = await registerAction(p, fd);
    if (r) {
      setError(r.ok ? null : r.message);
      toast({ kind: r.ok ? "success" : "error", title: r.message });
      if (r.ok && r.token) {
        router.replace(`/webinars/${w.slug}?t=${r.token}`);
        router.refresh();
      }
    }
    return r;
  }, undefined);
  const needLogin = w.price > 0 && !member?.loggedIn;
  const seatsOver = w.seatsLeft !== null && !w.full && 1 + guests > w.seatsLeft;
  const total = w.price * (1 + guests);
  return (
    <form
      ref={ref}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => act(fd));
      }}
      className="space-y-3.5"
    >
      <input type="hidden" name="webinar_id" value={w.id} />
      <Field label="Your name"><Input name="name" required defaultValue={member?.name ?? ""} autoComplete="name" placeholder="Meera Kulkarni" /></Field>
      <Field label="Email" hint="Your ticket and reminders go here."><Input name="email" type="email" required defaultValue={member?.email ?? ""} autoComplete="email" inputMode="email" placeholder="you@example.com" /></Field>
      <Field label="Phone (optional)"><Input name="phone" type="tel" defaultValue={member?.phone ?? ""} autoComplete="tel" inputMode="tel" placeholder="+91 98765 43210" /></Field>
      <div className="flex items-center justify-between rounded-xl bg-mist px-3.5 py-2.5">
        <div>
          <p className="text-[13px] font-medium">Bring guests</p>
          <p className="text-[12px] text-muted">Up to 3. Each takes a seat.</p>
        </div>
        <div className="flex items-center gap-3">
          <button type="button" aria-label="Fewer guests" disabled={guests === 0} onClick={() => setGuests((g) => g - 1)} className="grid size-9 place-items-center rounded-full bg-white shadow-card disabled:opacity-40"><Minus className="size-4" /></button>
          <span className="w-4 text-center font-semibold tabular-nums">{guests}</span>
          <button type="button" aria-label="More guests" disabled={guests === 3} onClick={() => setGuests((g) => g + 1)} className="grid size-9 place-items-center rounded-full bg-white shadow-card disabled:opacity-40"><Plus className="size-4" /></button>
        </div>
        <input type="hidden" name="guests" value={guests} />
      </div>
      {error && <p role="alert" className="rounded-xl bg-sale/5 px-3.5 py-2.5 text-[13px] text-sale">{error}</p>}
      {seatsOver && <p className="text-[12px] text-warn">Only {w.seatsLeft} seats left. With {guests} guest{guests > 1 ? "s" : ""} you'll join the waiting list.</p>}
      {needLogin ? (
        <Link href={`/login?next=${encodeURIComponent(`/webinars/${w.slug}`)}`} className="flex h-12 items-center justify-center rounded-full bg-brand text-[15px] font-semibold text-white shadow-glow">Log in to book · {formatINR(w.price)}</Link>
      ) : (
        <button disabled={pending} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand text-[15px] font-semibold text-white shadow-glow transition hover:bg-brand-600 active:scale-[0.98] disabled:opacity-60">
          {pending ? <Loader2 className="size-5 animate-spin" /> : <Ticket className="size-5" />}
          {w.full || seatsOver ? "Join the waiting list" : w.price > 0 ? `Reserve seat · ${formatINR(total)}` : "Save my seat, it's free"}
        </button>
      )}
      {w.price > 0 && !needLogin && <p className="text-center text-[12px] text-muted">We hold your seat first, then you pay online (or we call you to collect).</p>}
    </form>
  );
}

/** Desktop: sticky card. Phones: a sticky bottom bar that opens the same form in a bottom sheet. */
export function RegisterBox({ w, member, reg }: { w: BoxWebinar; member: BoxMember; reg: BoxReg | null }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (reg) setOpen(false);
  }, [reg]);
  const price = w.price > 0 ? formatINR(w.price) : "Free";
  const body = reg ? <Ticketcard w={w} reg={reg} /> : w.ended ? <p className="text-[14px] text-muted">Registration is closed because this event has finished.</p> : <RegisterForm w={w} member={member} />;
  return (
    <>
      <div id="register" className="hidden rounded-3xl border border-line bg-white p-5 shadow-card lg:block">
        <div className="mb-4 flex items-end justify-between">
          <p className="font-display text-3xl font-extrabold tracking-tight">{price}</p>
          {w.seatsLeft !== null && !w.ended && <p className={cn("text-[13px] font-semibold", w.seatsLeft <= 10 ? "text-sale" : "text-muted")}>{w.full ? "Full, waiting list open" : `${w.seatsLeft} seats left`}</p>}
        </div>
        {body}
      </div>
      <div className="fixed inset-x-0 bottom-[calc(58px+env(safe-area-inset-bottom))] z-40 border-t border-line bg-white/95 px-4 pt-3 backdrop-blur-xl lg:hidden">
        <div className="mx-auto flex max-w-xl items-center gap-3 pb-2.5">
          <div className="min-w-0">
            <p className="font-display text-xl font-extrabold leading-none">{price}</p>
            {w.seatsLeft !== null && !w.ended && <p className={cn("mt-1 text-[12px]", w.seatsLeft <= 10 ? "font-semibold text-sale" : "text-muted")}>{w.full ? "Full" : `${w.seatsLeft} seats left`}</p>}
          </div>
          <button onClick={() => setOpen(true)} className="ml-auto h-12 flex-1 rounded-full bg-brand px-6 text-[15px] font-semibold text-white shadow-glow active:scale-[0.98]">
            {reg ? (reg.status === "waitlist" ? "On the waiting list" : "View my ticket") : w.ended ? "Event finished" : w.full ? "Join waiting list" : "Register"}
          </button>
        </div>
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title={reg ? "Your ticket" : "Save your seat"} side="bottom">
        <div className="p-5">{body}</div>
      </Sheet>
    </>
  );
}
