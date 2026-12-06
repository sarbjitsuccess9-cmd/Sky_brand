"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { motion } from "motion/react";
import { ArrowLeft, Repeat, Terminal, Trash2 } from "lucide-react";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { useToast } from "@/components/ui/Toast";
import { fmtDate } from "../../money";
import { billLinks } from "../links";
import { deleteRecurring, toggleRecurring } from "../actions";
import type { RecurringRow } from "../recurring";
import { inr } from "./primitives";

const EVERY = { weekly: "Every week", monthly: "Every month", quarterly: "Every 3 months", yearly: "Every year" } as const;

export function RecurringManager({ rows, role }: { rows: RecurringRow[]; role: "entrepreneur" | "admin" }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const links = billLinks(role);
  const done = (r: { ok: boolean; message?: string; error?: string }) => { toast({ kind: r.ok ? "success" : "error", title: (r.ok ? r.message : r.error) ?? "" }); router.refresh(); };
  return (
    <div>
      <Link href={links.base} className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted hover:text-brand"><ArrowLeft className="size-4" /> All bills</Link>
      <div className="mb-5">
        <p className="eyebrow mb-1.5 text-brand">Run · Invoices</p>
        <h1 className="font-display text-[26px] font-bold leading-tight tracking-[-0.03em] sm:text-3xl">Recurring bills</h1>
        <p className="mt-1 max-w-xl text-[14px] text-muted">Rent, retainers, subscriptions — set it once and the bill appears on every due date.</p>
      </div>
      {rows.length === 0 ? (
        <div className="grid place-items-center rounded-2xl border border-line bg-white px-6 py-16 text-center">
          <span className="mb-3 grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand"><Repeat className="size-6" /></span>
          <p className="font-display text-lg font-bold">Nothing repeating yet</p>
          <p className="mt-1 max-w-sm text-[13px] text-muted">Open any issued bill in All bills, choose “Repeat on a schedule”, and pick how often.</p>
          <Link href={links.base} className="mt-4 inline-flex h-10 items-center rounded-full bg-brand px-5 text-[13px] font-semibold text-white">Go to All bills</Link>
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {rows.map((r, i) => (
            <motion.li key={r.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-2xl border border-line bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-display text-[16px] font-bold">{r.title || r.customer}</p>
                  <p className="text-[12.5px] text-muted">{EVERY[r.frequency]} · {inr(r.amount)} · {r.mode === "issue" ? "issued automatically" : "created as draft"}</p>
                </div>
                <LiquidToggle checked={r.active} label={r.active ? "Pause schedule" : "Resume schedule"} disabled={pending} onChange={(v) => start(async () => done(await toggleRecurring({ id: r.id, active: v })))} />
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-[12px]">
                <div className="rounded-xl bg-mist p-2.5"><dt className="text-faint">Next bill</dt><dd className="mt-0.5 font-semibold">{r.active ? fmtDate(r.nextRun) : "Paused"}</dd></div>
                <div className="rounded-xl bg-mist p-2.5"><dt className="text-faint">Made so far</dt><dd className="mt-0.5 font-semibold">{r.runs}</dd></div>
                <div className="rounded-xl bg-mist p-2.5"><dt className="text-faint">Ends</dt><dd className="mt-0.5 font-semibold">{r.endDate ? fmtDate(r.endDate) : "Never"}</dd></div>
              </dl>
              <div className="mt-3 flex items-center justify-between text-[12.5px]">
                <Link href={links.view(r.templateId)} className="truncate text-brand hover:underline">Copies {r.templateNo ?? `bill #${r.templateId}`}</Link>
                <button disabled={pending} onClick={() => { if (confirm("Delete this schedule? Bills it already made stay.")) start(async () => done(await deleteRecurring({ id: r.id }))); }} className="inline-flex items-center gap-1 text-faint hover:text-sale"><Trash2 className="size-3.5" /> Delete</button>
              </div>
            </motion.li>
          ))}
        </ul>
      )}
      <section className="mt-5 rounded-2xl bg-night p-5 text-white">
        <p className="flex items-center gap-2 font-display text-[15px] font-bold"><Terminal className="size-4 text-glow" /> How the bills get made</p>
        <p className="mt-1.5 text-[13px] text-white/70">Schedules are turned into bills by a small script. It is safe to run any time — it never bills twice for the same date. Run it by hand, or put it on a daily cron.</p>
        <pre className="mt-3 overflow-x-auto rounded-xl bg-white/10 p-3 text-[12px] text-glow">node --env-file-if-exists=.env.local scripts/invoicing-recurring.mjs{"\n"}node --env-file-if-exists=.env.local scripts/invoicing-recurring.mjs --dry   # preview only</pre>
      </section>
    </div>
  );
}
