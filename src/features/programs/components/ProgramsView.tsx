"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ArrowRight, CheckCircle2, RotateCcw } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { Button } from "@/components/ui/Button";
import { Img } from "@/components/ui/Bits";
import { userType, type PublicRole } from "@/features/auth/userTypes";
import { switchProgramAction } from "../actions";
import { KEEP_DAYS, PROGRAM_BLURB, PROGRAM_HOME, PROGRAM_LABEL, PROGRAM_ROLES } from "../programs";

export type LeftProgram = { role: PublicRole; until: string };

/** /programs — your current program and the others you could switch to (one at a time). */
export function ProgramsView({ current, left }: { current: PublicRole; left: LeftProgram[] }) {
  const [target, setTarget] = useState<PublicRole | null>(null);
  const [state, action, pending] = useActionState(switchProgramAction, undefined);
  const back = target ? left.find((l) => l.role === target) : undefined;

  return (
    <div>
      <div className="relative overflow-hidden rounded-3xl bg-night p-6 text-white sm:p-8">
        <div className="absolute -right-16 -top-16 size-64 rounded-full bg-brand/40 blur-[80px]" />
        <div className="relative flex flex-wrap items-center gap-5">
          <Img src={userType(current).image} alt="" className="size-20 rounded-2xl" />
          <div className="min-w-0 flex-1">
            <p className="eyebrow text-glow">Your program</p>
            <p className="mt-1 font-display text-2xl font-extrabold tracking-tight">{PROGRAM_LABEL[current]}</p>
            <p className="text-[14px] text-white/65">{PROGRAM_BLURB[current]}</p>
          </div>
          <Link href={PROGRAM_HOME[current]} className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[14px] font-semibold text-ink transition hover:bg-glow">
            Open my dashboard <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>

      <h2 className="mt-8 font-display text-xl font-bold tracking-tight">Want to try a different program?</h2>
      <p className="mt-1 max-w-2xl text-[14px] text-muted">
        You can be in one program at a time. When you switch, we keep your old program&apos;s data for {KEEP_DAYS} days — come back within that time and it&apos;s all there.
        After that it&apos;s cleared, and only a Sky Brand agent can recover it.
      </p>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {PROGRAM_ROLES.filter((r) => r !== current).map((r) => {
          const l = left.find((x) => x.role === r);
          return (
            <button key={r} type="button" onClick={() => setTarget(r)} className="group overflow-hidden rounded-3xl border border-line bg-white text-left transition hover:-translate-y-1 hover:shadow-lift">
              <Img src={userType(r).image} alt="" className="h-36 w-full" />
              <div className="p-5">
                <p className="font-display text-lg font-bold">{PROGRAM_LABEL[r]}</p>
                <p className="mt-1 text-[13px] text-muted">{PROGRAM_BLURB[r]}</p>
                {l ? (
                  <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-ok/10 px-3 py-1 text-[12px] font-semibold text-ok">
                    <RotateCcw className="size-3.5" /> Come back — data kept until {l.until}
                  </p>
                ) : (
                  <p className="mt-3 inline-flex items-center gap-1 text-[13px] font-semibold text-brand">
                    Switch to this program <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <Sheet open={target !== null} onClose={() => setTarget(null)} title={target ? `Switch to ${PROGRAM_LABEL[target]}` : "Switch program"}>
        {target && (
          <form action={action} className="space-y-4 p-5">
            <input type="hidden" name="to" value={target} />
            <p className="text-[14px] leading-relaxed text-muted">
              You&apos;ll leave <strong className="text-ink">{PROGRAM_LABEL[current]}</strong>.{" "}
              {back ? "Your old account is switched back on and you sign in again." : "Your details are carried over to a new sign-up."}
            </p>
            <ul className="space-y-2 rounded-2xl bg-mist p-4 text-[13px]">
              <li className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok" /> Nothing is deleted today — your {PROGRAM_LABEL[current]} data is kept for {KEEP_DAYS} days.</li>
              <li className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok" /> Switch back within {KEEP_DAYS} days and it&apos;s exactly as you left it.</li>
              <li className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok" /> After {KEEP_DAYS} days it&apos;s cleared; only a Sky Brand agent can recover it.</li>
              {current === "customer" && <li className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok" /> Your order history is never deleted.</li>}
            </ul>
            <label className="flex items-start gap-2 text-[14px]">
              <input type="checkbox" name="confirm" className="mt-1 size-4 accent-brand" />
              <span>I understand and want to switch to {PROGRAM_LABEL[target]}.</span>
            </label>
            {state?.error && <p className="rounded-xl bg-sale/10 px-3 py-2 text-[13px] font-medium text-sale">{state.error}</p>}
            <Button type="submit" size="lg" className="w-full" disabled={pending} arrow>
              {pending ? "Switching…" : back ? "Go back to this program" : "Switch program"}
            </Button>
          </form>
        )}
      </Sheet>
    </div>
  );
}
