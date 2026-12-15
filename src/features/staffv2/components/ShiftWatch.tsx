"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Clock, ShieldAlert, ShieldCheck } from "lucide-react";

type Props = { gate: { restricted: boolean; minutesLeft: number | null; twofa: "ok" | "setup" | "overdue"; twofaDaysLeft: number | null } | null; breakGlass: boolean };

/**
 * Shift awareness for staff with login hours: counts down locally from the server's `minutesLeft`, warns 10 minutes before the end,
 * and sends the person to /admin/signed-out when the shift is over (the server enforces the same rule on every request).
 * Also shows the 2-step reminder and the break-glass banner.
 */
export function ShiftWatch({ gate, breakGlass }: Props) {
  const [left, setLeft] = useState<number | null>(gate?.restricted ? gate.minutesLeft : null);
  const end = useRef<number | null>(gate?.restricted && gate.minutesLeft != null ? Date.now() + gate.minutesLeft * 60_000 : null);
  useEffect(() => {
    if (end.current === null) return;
    const tick = () => {
      const m = Math.ceil((end.current! - Date.now()) / 60_000);
      setLeft(m);
      if (m <= 0) window.location.href = "/admin/signed-out?why=shift_end";
    };
    tick();
    const t = setInterval(tick, 15_000);
    return () => clearInterval(t);
  }, []);
  return (
    <>
      {breakGlass && (
        <div role="alert" className="mb-3 flex items-center gap-2 rounded-2xl border border-sale/30 bg-sale/5 px-4 py-2.5 text-[13px]">
          <ShieldAlert className="size-4 shrink-0 text-sale" /> <span><b>Break-glass access is on.</b> You have owner-level access for a short time; every action is logged with your reason.</span>
        </div>
      )}
      {left !== null && left <= 10 && left > 0 && (
        <div role="alert" data-testid="shift-warning" className="mb-3 flex items-center gap-2 rounded-2xl border border-warn/30 bg-warn/5 px-4 py-2.5 text-[13px]">
          <Clock className="size-4 shrink-0 text-warn" /> <span>Your shift ends in <b>{left} minute{left === 1 ? "" : "s"}</b>. Finish what you are doing — you will be signed out automatically.</span>
        </div>
      )}
      {gate?.twofa === "setup" && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl border border-brand/25 bg-brand-50 px-4 py-2.5 text-[13px]">
          <ShieldCheck className="size-4 shrink-0 text-brand" /> <span>Your position needs 2-step sign-in. {gate.twofaDaysLeft} day{gate.twofaDaysLeft === 1 ? "" : "s"} left to set it up.</span>
          <Link href="/admin/account?twofa=1" className="font-semibold text-brand">Set it up →</Link>
        </div>
      )}
    </>
  );
}
