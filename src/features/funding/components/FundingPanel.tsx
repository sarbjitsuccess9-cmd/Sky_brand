"use client";

import { useEffect, useRef, useState } from "react";
import { BadgeCheck, CalendarClock, Check, ChevronRight, FileText, Inbox, Landmark, Loader2, Phone, Send, Sparkles, Upload, X } from "lucide-react";
import { CallbackButton, LiveChatButton } from "@/features/support/components/SupportActions";
import { cn } from "@/lib/utils";
import { formatDate, formatINR, timeAgo } from "@/lib/format";
import { markLoanMessagesReadAction, sendLoanMessageAction, uploadRequestedDocAction, withdrawApplicationAction } from "../actions";
import { STATUS_LABEL, TIMELINE, timelineStep, type AppView, type DocView, type FundingView, type LoanStatus } from "../types";
import { ApplyWizard } from "./ApplyWizard";
import { useFundingAction } from "./hooks";
import { btnBase, inputBase, THEMES, type Theme } from "./theme";

// The whole member-facing Funding & loans page. Same component in every panel; `theme` only changes the colours.

const TONE_OF: Record<LoanStatus, "ok" | "warn" | "bad" | "info"> = {
  submitted: "info", agent_call: "info", eligibility_review: "info", eligible: "ok", not_eligible: "bad", documents_requested: "warn", documents_received: "info",
  approved: "ok", rejected: "bad", disbursed: "ok", closed: "bad",
};
const HOW = [
  ["Tell us what you need", "A short form: amount, business and your last 6 months of sales."],
  ["An agent calls you", "A real person understands your business and checks eligibility."],
  ["Share a few documents", "Upload what the lender asks for, right here — no paperwork run-around."],
  ["Get your decision", "If approved, you see the amount and lender here, with clear next steps."],
];

export function FundingPanel({ view, theme }: { view: FundingView; theme: Theme }) {
  const t = THEMES[theme];
  const [tab, setTab] = useState<"status" | "messages">("status");
  const [applying, setApplying] = useState<{ productId?: number } | null>(null);
  const cur = view.current;
  const showWizard = applying && view.canApply;

  return (
    <div className="space-y-5">
      {/* Hero — hard to miss in every panel */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1463ff] via-[#2a4bff] to-[#7c3aed] p-6 text-white sm:p-8">
        <div aria-hidden className="absolute -right-10 -top-10 size-56 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="max-w-xl">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white/80">
              <Landmark className="size-3.5" /> Funding &amp; loans
            </p>
            <h1 style={{ color: "#fff" }} className="mt-1.5 font-display text-[26px] font-extrabold leading-tight tracking-tight sm:text-[32px]">Grow faster with money that fits your business</h1>
            <p style={{ color: "rgba(255,255,255,.88)" }} className="mt-2 text-[14px]">Apply in about 5 minutes. A Sky agent calls you, checks eligibility and brings the right lender to you.</p>
          </div>
          {view.canApply && !showWizard && (
            <button type="button" onClick={() => setApplying({})} className={cn(btnBase, "h-12 bg-white px-6 text-[#1463ff] hover:bg-white/90")}>
              <Sparkles className="size-4" /> {cur ? "Apply again" : "Start my application"}
            </button>
          )}
          {!view.canApply && view.blockedUntil && (
            <p className="flex items-center gap-2 rounded-2xl bg-white/15 px-4 py-2.5 text-[13px] font-semibold">
              <CalendarClock className="size-4" /> You can apply again on {formatDate(view.blockedUntil)}
            </p>
          )}
        </div>
      </section>

      {showWizard && <ApplyWizard view={view} theme={theme} productId={applying.productId} onCancel={() => setApplying(null)} />}

      {!showWizard && cur && (
        <>
          <div className={cn("flex gap-1 rounded-full p-1", t.soft)} role="tablist">
            <button role="tab" aria-selected={tab === "status"} onClick={() => setTab("status")} className={cn("flex-1 rounded-full px-4 py-2 text-[13.5px] font-semibold transition sm:flex-none", tab === "status" ? t.btn : t.muted)}>
              My application
            </button>
            <button role="tab" aria-selected={tab === "messages"} onClick={() => setTab("messages")} className={cn("flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-2 text-[13.5px] font-semibold transition sm:flex-none", tab === "messages" ? t.btn : t.muted)}>
              Messages
              {view.unread > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold leading-5 text-white">{view.unread}</span>}
            </button>
          </div>
          {tab === "status" ? <StatusView app={cur} view={view} theme={theme} /> : <MessageBox app={cur} unread={view.unread} theme={theme} />}
        </>
      )}

      {!showWizard && !cur && <Intro view={view} theme={theme} onApply={(productId) => setApplying({ productId })} />}
      {!showWizard && cur && view.canApply && <Products view={view} theme={theme} onApply={(productId) => setApplying({ productId })} compact />}

      {!showWizard && view.past.length > 0 && (
        <section className={cn("p-5", t.card)}>
          <h2 className={cn("text-[15px] font-bold", t.text)}>Earlier applications</h2>
          <ul className={cn("mt-2 divide-y", t.divide)}>
            {view.past.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13.5px]">
                <span className={t.text}>
                  <span className="font-mono text-[12px]">{p.ref}</span> · {formatINR(p.amount_requested)} · {formatDate(p.created_at)}
                </span>
                <Tag theme={theme} tone={TONE_OF[p.status]}>{STATUS_LABEL[p.status]}{p.amount_allotted ? ` · ${formatINR(p.amount_allotted)}` : ""}</Tag>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={cn("flex flex-wrap items-center justify-between gap-3 p-5", t.card)}>
        <div>
          <p className={cn("text-[14px] font-bold", t.text)}>Questions about funding?</p>
          <p className={cn("text-[13px]", t.muted)}>Talk to the Sky funding team — we explain every step in plain words.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <LiveChatButton topic="funding" context="funding and loans" label="Chat with us" variant="outline" />
          <CallbackButton topic="funding" context="funding and loans" label="Get a call" variant="outline" />
        </div>
      </section>
    </div>
  );
}

export function Tag({ theme, tone, children }: { theme: Theme; tone: "ok" | "warn" | "bad" | "info" | "muted"; children: React.ReactNode }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-bold", THEMES[theme].tone[tone])}>{children}</span>;
}

/* ── Empty state: how it works + products ───────────────────────────────────────────────────── */
function Intro({ view, theme, onApply }: { view: FundingView; theme: Theme; onApply: (productId?: number) => void }) {
  const t = THEMES[theme];
  return (
    <>
      <section className={cn("p-5 sm:p-6", t.card)}>
        <h2 className={cn("font-display text-[18px] font-bold", t.text)}>How it works</h2>
        <ol className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {HOW.map(([h, b], i) => (
            <li key={h} className="flex gap-3">
              <span className={cn("grid size-8 shrink-0 place-items-center rounded-full text-[13px] font-bold", t.dotOn)}>{i + 1}</span>
              <span>
                <span className={cn("block text-[14px] font-bold", t.text)}>{h}</span>
                <span className={cn("block text-[13px]", t.muted)}>{b}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>
      <Products view={view} theme={theme} onApply={onApply} />
    </>
  );
}

function Products({ view, theme, onApply, compact }: { view: FundingView; theme: Theme; onApply: (productId?: number) => void; compact?: boolean }) {
  const t = THEMES[theme];
  if (!view.products.length) return null;
  return (
    <section>
      <h2 className={cn("mb-3 font-display text-[18px] font-bold", t.text)}>{compact ? "Need more funding? Pick a loan type" : "Loans we can help you with"}</h2>
      <div className="grid gap-4 md:grid-cols-3">
        {view.products.map((p) => (
          <article key={p.id} className={cn("flex flex-col p-5", t.card)}>
            <div className="flex items-start justify-between gap-2">
              <h3 className={cn("text-[16px] font-bold", t.text)}>{p.title}</h3>
              {p.badge && <Tag theme={theme} tone="info">{p.badge}</Tag>}
            </div>
            <p className={cn("mt-1.5 flex-1 text-[13.5px]", t.muted)}>{p.blurb}</p>
            <p className={cn("mt-4 font-display text-[20px] font-extrabold", t.text)}>
              {formatINR(p.min_amount)} – {formatINR(p.max_amount)}
            </p>
            <p className={cn("text-[12.5px]", t.muted)}>
              {p.min_tenure}–{p.max_tenure} months{p.indicative_rate ? ` · ${p.indicative_rate}` : ""}
            </p>
            <p className={cn("mt-1 text-[11.5px] italic", t.muted)}>Indicative only. Your final offer depends on the lender&apos;s review.</p>
            {view.canApply && (
              <button type="button" onClick={() => onApply(p.id)} className={cn(btnBase, t.btn2, "mt-4 h-10")}>
                Apply for this <ChevronRight className="size-4" />
              </button>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

/* ── Status of the current application ──────────────────────────────────────────────────────── */
function StatusView({ app, view, theme }: { app: AppView; view: FundingView; theme: Theme }) {
  const t = THEMES[theme];
  const step = timelineStep(app.status);
  const finished = ["not_eligible", "rejected", "disbursed", "closed"].includes(app.status);
  const open = app.docs.filter((d) => d.source === "request" && (d.status === "requested" || d.status === "rejected"));
  const [withdrawing, setWithdrawing] = useState(false);

  return (
    <div className="space-y-5">
      {(app.status === "approved" || app.status === "disbursed") && app.amount_allotted && (
        <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 p-5 text-white sm:p-6">
          <div className="flex flex-wrap items-center gap-4">
            <span className="grid size-12 place-items-center rounded-2xl bg-white/20">
              <BadgeCheck className="size-7" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-white/80">{app.status === "disbursed" ? "Disbursed" : "Approved"}</p>
              <p className="font-display text-[26px] font-extrabold leading-tight sm:text-[32px]">
                {formatINR(app.amount_allotted)} allotted{app.lender ? ` by ${app.lender.name}` : ""}
              </p>
              {app.decision_note && <p className="mt-1 text-[13.5px] text-white/90">{app.decision_note}</p>}
            </div>
            {app.lender?.logo && <img src={app.lender.logo} alt={app.lender.name} className="h-10 max-w-28 rounded-lg bg-white object-contain p-1.5" />}
          </div>
          {app.status === "approved" && (
            <ol className="mt-5 grid gap-3 text-[13.5px] sm:grid-cols-3">
              {["Our agent calls you to confirm the offer, rate and instalments.", "You review and e-sign the loan agreement with the lender.", "The money is sent to your business bank account."].map((s, i) => (
                <li key={s} className="flex gap-2.5 rounded-xl bg-white/15 p-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white text-[12px] font-bold text-emerald-700">{i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {(app.status === "rejected" || app.status === "not_eligible" || (app.status === "closed" && app.reapply_after)) && (
        <section className={cn("flex items-start gap-3 p-5", t.card)}>
          <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", t.tone.bad)}>
            <X className="size-5" />
          </span>
          <div>
            <p className={cn("text-[15px] font-bold", t.text)}>{app.status === "rejected" ? "We couldn't approve this application." : "This one didn't work out this time."}</p>
            {app.decision_note && <p className={cn("mt-1 text-[13.5px]", t.muted)}>{app.decision_note}</p>}
            {app.reapply_after && (
              <p className={cn("mt-2 inline-flex items-center gap-1.5 text-[13.5px] font-semibold", t.text)}>
                <CalendarClock className="size-4" /> You can apply again on {formatDate(app.reapply_after)}.
              </p>
            )}
          </div>
        </section>
      )}

      <section className={cn("p-5 sm:p-6", t.card)}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className={cn("font-mono text-[12px]", t.muted)}>{app.ref} · applied {formatDate(app.created_at)}</p>
            <h2 className={cn("mt-0.5 font-display text-[20px] font-bold", t.text)}>
              {formatINR(app.amount_requested)} for {app.tenure_months} months
            </h2>
            <p className={cn("text-[13.5px]", t.muted)}>{app.purpose}</p>
          </div>
          <Tag theme={theme} tone={TONE_OF[app.status]}>{STATUS_LABEL[app.status]}</Tag>
        </div>

        <ol className="mt-6 grid grid-cols-6 gap-1">
          {TIMELINE.map((label, i) => {
            const done = i < step.index || (i === step.index && step.done);
            const here = i === step.index && !step.done && !step.failed;
            const bad = i === step.index && step.failed;
            return (
              <li key={label} className="flex flex-col items-center gap-1.5 text-center">
                <div className="flex w-full items-center">
                  <span className={cn("h-0.5 flex-1", i === 0 ? "opacity-0" : done || here || bad ? "bg-emerald-500" : "bg-current opacity-10")} />
                  <span className={cn("grid size-8 shrink-0 place-items-center rounded-full text-[12px] font-bold", bad ? t.dotBad : done ? "bg-emerald-500 text-white" : here ? cn(t.dotOn, "ring-4 ring-current/10") : t.dot)}>
                    {bad ? <X className="size-4" /> : done ? <Check className="size-4" /> : i + 1}
                  </span>
                  <span className={cn("h-0.5 flex-1", i === TIMELINE.length - 1 ? "opacity-0" : done ? "bg-emerald-500" : "bg-current opacity-10")} />
                </div>
                <span className={cn("text-[10.5px] font-semibold leading-tight sm:text-[12px]", here || bad ? t.text : t.muted)}>{label}</span>
              </li>
            );
          })}
        </ol>

        {!finished && app.status !== "approved" && (
          <p className={cn("mt-5 rounded-xl p-3.5 text-[13.5px]", t.soft, t.text)}>
            {app.status === "submitted" || app.status === "agent_call" ? (
              <>
                <Phone className="mr-1.5 inline size-4" />
                {app.assigned_agent ? `${app.assigned_agent} from Sky will call you` : "A Sky agent will call you"} on <strong>{app.contact_phone}</strong> to understand your business. Please keep your phone handy.
              </>
            ) : app.status === "eligibility_review" ? (
              "We're checking your eligibility. This usually takes a day or two."
            ) : app.status === "eligible" ? (
              "Good news — you look eligible. We'll ask for a few documents next."
            ) : app.status === "documents_requested" ? (
              "We need a few documents from you — upload them below and we'll move straight ahead."
            ) : (
              "We have your documents and the lender is reviewing your application."
            )}
          </p>
        )}
      </section>

      {open.length > 0 && (
        <section className={cn("p-5 sm:p-6", t.card)}>
          <h2 className={cn("flex items-center gap-2 text-[16px] font-bold", t.text)}>
            <Upload className="size-4" /> Documents we need from you
          </h2>
          <ul className={cn("mt-3 divide-y", t.divide)}>
            {open.map((d) => (
              <DocRequest key={d.id} doc={d} theme={theme} />
            ))}
          </ul>
        </section>
      )}

      <section className={cn("p-5 sm:p-6", t.card)}>
        <h2 className={cn("text-[16px] font-bold", t.text)}>Your documents</h2>
        <ul className={cn("mt-2 divide-y", t.divide)}>
          {app.docs.filter((d) => d.file_url).map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13.5px]">
              <a href={d.file_url!} target="_blank" rel="noreferrer" className={cn("flex items-center gap-2 font-semibold hover:underline", t.text)}>
                <FileText className="size-4" /> {d.title}
              </a>
              <span className="flex items-center gap-2">
                <span className={cn("text-[12px]", t.muted)}>{d.uploaded_at ? timeAgo(d.uploaded_at) : ""}</span>
                <Tag theme={theme} tone={d.status === "accepted" ? "ok" : d.status === "rejected" ? "bad" : "info"}>{d.status === "uploaded" ? "In review" : d.status}</Tag>
              </span>
            </li>
          ))}
          {!app.docs.some((d) => d.file_url) && <li className={cn("py-2.5 text-[13.5px]", t.muted)}>Nothing uploaded yet.</li>}
        </ul>
        <p className={cn("mt-3 text-[12px]", t.muted)}>
          Aadhaar {app.aadhaar_masked} · PAN {app.pan_masked} — stored encrypted, only the last 4 characters are ever shown.
        </p>
      </section>

      {app.events.length > 0 && (
        <section className={cn("p-5 sm:p-6", t.card)}>
          <h2 className={cn("text-[16px] font-bold", t.text)}>What&apos;s happened so far</h2>
          <ul className="mt-3 space-y-2.5">
            {app.events.slice(0, 8).map((e) => (
              <li key={e.id} className="flex gap-3 text-[13.5px]">
                <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", t.dotOn)} />
                <span className={t.text}>
                  <span className="font-semibold">{e.event.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase())}</span>
                  {e.detail && <span className={t.muted}> — {e.detail}</span>}
                  <span className={cn("block text-[12px]", t.muted)}>{timeAgo(e.created_at)}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!finished && !view.canApply && (
        <form action={withdrawApplicationAction} onSubmit={(e) => { if (!window.confirm("Withdraw this application?")) e.preventDefault(); else setWithdrawing(true); }} className="text-center">
          <input type="hidden" name="application_id" value={app.id} />
          <button disabled={withdrawing} className={cn("text-[13px] font-semibold underline-offset-2 hover:underline", t.muted)}>Withdraw my application</button>
        </form>
      )}
    </div>
  );
}

function DocRequest({ doc, theme }: { doc: DocView; theme: Theme }) {
  const t = THEMES[theme];
  const [run, pending] = useFundingAction(uploadRequestedDocAction);
  return (
    <li className="py-3.5">
      <p className={cn("text-[14px] font-bold", t.text)}>{doc.title}</p>
      {doc.note && <p className={cn("text-[13px]", t.muted)}>{doc.note}</p>}
      {doc.status === "rejected" && <p className="mt-1 text-[13px] font-semibold text-red-500">Please upload this again{doc.review_note ? `: ${doc.review_note}` : "."}</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(new FormData(e.currentTarget));
        }}
        className="mt-2.5 flex flex-wrap items-center gap-2"
      >
        <input type="hidden" name="doc_id" value={doc.id} />
        <input name="file" type="file" required accept="application/pdf,image/*" className={cn(inputBase, t.input, "h-auto min-w-0 max-w-xs flex-1 py-2 text-[13px] file:mr-3 file:rounded-full file:border-0 file:bg-current/10 file:px-3 file:py-1 file:text-[12px] file:font-semibold")} />
        <button disabled={pending} className={cn(btnBase, t.btn, "h-10")}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />} Upload
        </button>
      </form>
    </li>
  );
}

/* ── Message box ────────────────────────────────────────────────────────────────────────────── */
function MessageBox({ app, unread, theme }: { app: AppView; unread: number; theme: Theme }) {
  const t = THEMES[theme];
  const list = useRef<HTMLDivElement>(null);
  const [run, pending] = useFundingAction(sendLoanMessageAction, () => {
    if (box.current) box.current.value = "";
  });
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (unread > 0) void markLoanMessagesReadAction();
  }, [unread]);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [app.messages.length]);

  return (
    <section className={cn("overflow-hidden", t.card)}>
      <div ref={list} className="max-h-[460px] min-h-56 space-y-3 overflow-y-auto p-4 sm:p-5">
        {app.messages.length === 0 && (
          <div className={cn("grid place-items-center gap-2 py-10 text-center text-[13.5px]", t.muted)}>
            <Inbox className="size-8 opacity-60" />
            No messages yet. Write to your agent below.
          </div>
        )}
        {app.messages.map((m) => {
          const mine = m.sender === "member";
          return (
            <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13.5px]", mine ? t.bubbleOut : t.bubbleIn)}>
                {!mine && <p className="mb-0.5 text-[11.5px] font-bold opacity-70">{m.sender_name || "Sky Funding desk"}{m.sender === "lender" ? " · Lender" : ""}</p>}
                <p className="whitespace-pre-wrap">{m.body}</p>
                <p className="mt-1 text-[10.5px] opacity-60">{timeAgo(m.created_at)}</p>
              </div>
            </div>
          );
        })}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(new FormData(e.currentTarget));
        }}
        className={cn("flex items-end gap-2 border-t p-3", t.line)}
      >
        <input type="hidden" name="application_id" value={app.id} />
        <textarea ref={box} name="body" required rows={2} maxLength={2000} placeholder="Write to your funding agent…" className={cn(inputBase, t.input, "h-auto resize-none py-2.5")} />
        <button disabled={pending} className={cn(btnBase, t.btn)} aria-label="Send">
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
        </button>
      </form>
    </section>
  );
}
