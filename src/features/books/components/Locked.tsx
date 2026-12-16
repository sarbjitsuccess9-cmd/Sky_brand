import Link from "next/link";
import { Check, Lock } from "lucide-react";
import { PageHeader } from "@/features/engine/shared/ui";
import type { BooksAccess } from "../owner";
import { inr } from "../types";

const POINTS = [
  "Double-entry books made simple: day book, bills, bank and cash",
  "Profit & loss, balance sheet and cash-flow in one click",
  "GST working sheets (GSTR-1 / 3B) and TDS tracker",
  "Returns calendar with reminders and an ITR manager with tax estimate",
  "Export to Excel / CSV or print as PDF for your CA",
];

/** Upgrade prompt for plans above the price ceiling, or when the switch is off. */
export function BooksLocked({ a }: { a: BooksAccess }) {
  const off = a.lockedWhy === "flag";
  const high = a.lockedWhy === "plan" && a.planPrice > a.cap;
  return (
    <>
      <PageHeader eyebrow="Run · Books & tax" title="Books that keep you ready for tax time" description="Know your profit, your GST and your due dates without learning accounting." />
      <div className="rounded-3xl border border-line bg-white p-6 sm:p-8">
        <span className="grid size-11 place-items-center rounded-2xl bg-brand/10 text-brand"><Lock className="size-5" /></span>
        {off ? (
          <>
            <h2 className="mt-4 font-display text-2xl font-bold tracking-[-0.03em]">Books are switched off for now</h2>
            <p className="mt-1 text-[14px] text-muted">We&apos;re tuning this area. Everything else in your Engine works as usual - check back soon.</p>
          </>
        ) : high ? (
          <>
            <h2 className="mt-4 font-display text-2xl font-bold tracking-[-0.03em]">Your {a.planLabel} plan has a dedicated finance team</h2>
            <p className="mt-1 max-w-xl text-[14px] text-muted">The in-app books come with plans up to {inr(a.cap)}. On {a.planLabel} your accounts, GST and ITR are handled with Sky&apos;s finance team - talk to us and we&apos;ll set it up for you.</p>
          </>
        ) : (
          <>
            <h2 className="mt-4 font-display text-2xl font-bold tracking-[-0.03em]">Included with Business Engine plans</h2>
            <p className="mt-1 text-[14px] text-muted">You are on {a.planLabel || "a free"} plan. Pick a plan and your books open straight away.</p>
          </>
        )}
        {!off && <ul className="mt-5 space-y-2.5">{POINTS.map((p) => <li key={p} className="flex items-start gap-2.5 text-[14px]"><Check className="mt-0.5 size-4 shrink-0 text-ok" />{p}</li>)}</ul>}
        <div className="mt-6 flex flex-wrap gap-2">
          {high ? <Link href="/engine/help" className="inline-flex h-11 items-center rounded-full bg-brand px-5 text-[14px] font-semibold text-white">Talk to the finance team</Link> : !off && <Link href="/engine/billing" className="inline-flex h-11 items-center rounded-full bg-brand px-5 text-[14px] font-semibold text-white">See plans &amp; upgrade</Link>}
          <Link href="/engine" className="inline-flex h-11 items-center rounded-full border border-line px-5 text-[14px] font-semibold">Back to your Engine</Link>
        </div>
      </div>
    </>
  );
}
