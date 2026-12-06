"use client";

import { useState } from "react";
import { Check, Search, Undo2 } from "lucide-react";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { Input } from "@/components/ui/Form";
import { cn } from "@/lib/utils";
import { setRegistrationAction, setWebinarStatusAction } from "../actions";
import type { AdminReg } from "../queries";

/** Publish / approve / decline / cancel buttons for one webinar. */
export function StatusButtons({ id, status, compact }: { id: number; status: string; compact?: boolean }) {
  const btn = (to: string, label: string, variant: "primary" | "ok" | "danger" | "outline") => (
    <ActionForm key={to} action={setWebinarStatusAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={to} />
      <SubmitButton size={compact ? "sm" : "md"} variant={variant}>{label}</SubmitButton>
    </ActionForm>
  );
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {status === "pending" && (
        <>
          {btn("published", "Approve & publish", "ok")}
          {btn("rejected", "Decline", "danger")}
        </>
      )}
      {(status === "draft" || status === "cancelled" || status === "rejected") && btn("published", "Publish", "ok")}
      {status === "published" && (
        <>
          {btn("draft", "Unpublish", "outline")}
          {btn("cancelled", "Cancel event", "danger")}
        </>
      )}
    </div>
  );
}

function Op({ id, op, label, variant = "outline", size = "sm" }: { id: number; op: string; label: React.ReactNode; variant?: "primary" | "ok" | "danger" | "outline" | "ghost"; size?: "xs" | "sm" | "md" }) {
  return (
    <ActionForm action={setRegistrationAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="op" value={op} />
      <SubmitButton size={size} variant={variant}>{label}</SubmitButton>
    </ActionForm>
  );
}

export function RegActions({ r }: { r: AdminReg }) {
  return (
    <div className="flex flex-wrap justify-end gap-1">
      {r.status === "waitlist" && <Op id={r.id} op="confirm" label="Move in" size="xs" variant="ok" />}
      {r.status === "registered" && r.pay_status === "pending" && <Op id={r.id} op="mark_paid" label="Mark paid" size="xs" variant="ok" />}
      {r.status === "registered" && !r.attended && <Op id={r.id} op="checkin" label="Check in" size="xs" variant="primary" />}
      {r.attended ? <Op id={r.id} op="undo_checkin" label="Undo" size="xs" variant="ghost" /> : null}
      {r.status !== "cancelled" && <Op id={r.id} op="cancel" label="Cancel" size="xs" variant="danger" />}
    </div>
  );
}

/** Door screen: big search, one tap to check someone in. Works on a phone. */
export function CheckInList({ regs }: { regs: AdminReg[] }) {
  const [q, setQ] = useState("");
  const active = regs.filter((r) => r.status === "registered");
  const seats = (r: AdminReg) => 1 + r.guests;
  const here = active.filter((r) => r.attended).reduce((n, r) => n + seats(r), 0);
  const total = active.reduce((n, r) => n + seats(r), 0);
  const needle = q.trim().toLowerCase();
  const shown = active.filter((r) => !needle || `${r.name} ${r.email} ${r.phone ?? ""} ${r.token.slice(0, 6)}`.toLowerCase().includes(needle));
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-night p-4 text-white">
        <p className="font-mono text-[11px] uppercase tracking-widest text-glow">Checked in</p>
        <p className="font-display text-4xl font-extrabold tabular-nums">{here} <span className="text-xl text-white/50">/ {total}</span></p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-glow transition-all" style={{ width: `${total ? (here / total) * 100 : 0}%` }} /></div>
      </div>
      <label className="relative block">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-faint" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, phone or ticket code" className="h-14 pl-12 text-base" autoFocus />
      </label>
      <ul className="space-y-2">
        {shown.map((r) => (
          <li key={r.id} className={cn("flex items-center gap-3 rounded-2xl border bg-white p-3.5", r.attended ? "border-ok/40 bg-ok/5" : "border-line")}>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold">{r.name} {r.guests > 0 && <span className="text-[12px] font-normal text-muted">+{r.guests}</span>}</p>
              <p className="truncate text-[12px] text-muted">{r.email}{r.phone ? ` · ${r.phone}` : ""} · #{r.token.slice(0, 6)}{r.pay_status === "pending" && <span className="ml-1 font-semibold text-warn">· unpaid</span>}</p>
            </div>
            {r.attended ? (
              <div className="flex items-center gap-2"><span className="inline-flex items-center gap-1 text-[13px] font-semibold text-ok"><Check className="size-4" /> Here</span><Op id={r.id} op="undo_checkin" label={<Undo2 className="size-3.5" />} size="sm" variant="ghost" /></div>
            ) : (
              <Op id={r.id} op="checkin" label="Check in" size="md" variant="primary" />
            )}
          </li>
        ))}
        {!shown.length && <li className="rounded-2xl bg-mist p-6 text-center text-[14px] text-muted">{active.length ? "No one matches that search." : "No registered guests yet."}</li>}
      </ul>
    </div>
  );
}
