"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarClock, Check, ClipboardCopy, Hand, Headset, MessageSquareQuote, RotateCcw, Search, Send, Siren, ThumbsDown, ThumbsUp, UserRoundCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { rateRunAction, saveRunAction, type RunResult } from "../guide-actions";
import { parseJson, parseOptions, showIf, triggeredEscalations, validateAnswer, type AnswerMap, type EscRule, type GuideQuestion } from "../lib";

export type ConsoleGuide = { id: number; slug: string; name: string; category: string; summary: string | null; keywords: string | null; venture_slug: string | null };
export type ConsoleFull = ConsoleGuide & { version: number; intro_script: string | null; closing_script: string | null; enquiry_category: string | null; escalate_team: string | null; escalation: string | null; questions: (GuideQuestion & { id: number })[]; answers: { id: number; kind: string; title: string; body: string; keywords: string | null }[] };

const box = "rounded-2xl border border-line bg-white";
const inp = "h-10 w-full rounded-xl border border-line bg-white px-3 text-[14px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
const KIND: Record<string, { label: string; cls: string }> = { warning: { label: "Careful", cls: "bg-sale/10 text-sale" }, objection: { label: "If they say…", cls: "bg-warn/10 text-warn" }, faq: { label: "Answer", cls: "bg-brand-50 text-brand-700" }, snippet: { label: "Say this", cls: "bg-ok/10 text-ok" } };

/** Searchable service catalogue. */
export function GuideFinder({ guides, q: initial, activeSlug }: { guides: ConsoleGuide[]; q?: string; activeSlug?: string }) {
  const [q, setQ] = useState(initial ?? "");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "/" && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) { e.preventDefault(); ref.current?.focus(); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = guides.filter((g) => !words.length || words.every((w) => `${g.name} ${g.category} ${g.summary ?? ""} ${g.keywords ?? ""}`.toLowerCase().includes(w)));
  const cats = [...new Set(hits.map((g) => g.category))];
  return (
    <div className="space-y-3">
      <div className="relative max-w-2xl">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-faint" />
        <input ref={ref} value={q} onChange={(e) => setQ(e.target.value)} autoFocus={!activeSlug} placeholder="What is the call about? GST, trademark, loan, drone, plan…" aria-label="Search services" className={cn(inp, "h-12 rounded-full pl-10 text-[15px]")} />
      </div>
      {cats.map((c) => (
        <div key={c}>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-faint">{c}</p>
          <div className="flex flex-wrap gap-2">
            {hits.filter((g) => g.category === c).map((g) => (
              <Link key={g.id} href={`/admin/support/guide?g=${g.slug}`} title={g.summary ?? ""} className={cn("rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition", activeSlug === g.slug ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink")}>{g.name}</Link>
            ))}
          </div>
        </div>
      ))}
      {!hits.length && <p className="text-[13.5px] text-muted">No guide matches “{q}”. Try a shorter word, or ask your manager to add one.</p>}
    </div>
  );
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function GuideRunner({ guide }: { guide: ConsoleFull }) {
  const [cust, setCust] = useState({ name: "", phone: "", email: "", city: "" });
  const [ans, setAns] = useState<AnswerMap>({});
  const [note, setNote] = useState("");
  const [cb, setCb] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [touched, setTouched] = useState(false);
  const [aq, setAq] = useState("");
  const [result, setResult] = useState<RunResult | null>(null);
  const [rated, setRated] = useState<null | boolean>(null);
  const [fb, setFb] = useState("");
  const [copied, setCopied] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const [tab, setTab] = useState<"ask" | "help">("ask");

  useEffect(() => {
    if (result) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [result]);

  const visible = guide.questions.filter((q) => showIf(q.show_if, ans));
  const errors = useMemo(() => Object.fromEntries(visible.map((q) => [q.q_key, validateAnswer(q, ans[q.q_key])])), [visible, ans]);
  const required = visible.filter((q) => q.required);
  const done = required.filter((q) => !errors[q.q_key]).length;
  const flags = useMemo(() => triggeredEscalations(parseJson<EscRule[]>(guide.escalation, []), ans), [guide.escalation, ans]);
  const aw = guide.answers.filter((a) => !aq || `${a.title} ${a.body} ${a.keywords ?? ""}`.toLowerCase().includes(aq.toLowerCase()));
  const set = (k: string, v: string | string[]) => { setTouched(true); setAns((a) => ({ ...a, [k]: v })); };
  const ready = !!cust.name.trim() && done === required.length;

  const submit = (outcome: "save" | "lead" | "enquiry" | "callback" | "escalate") =>
    start(async () => {
      const r = await saveRunAction({ guideId: guide.id, customer: cust, answers: ans, outcome, callbackAt: cb || undefined, note, seconds });
      setResult(r);
    });

  const reset = () => { setCust({ name: "", phone: "", email: "", city: "" }); setAns({}); setNote(""); setCb(""); setSeconds(0); setTouched(false); setResult(null); setRated(null); setFb(""); };

  if (result?.ok)
    return (
      <div className={cn(box, "space-y-4 p-6")}>
        <p className="flex items-center gap-2 text-lg font-semibold text-ok"><Check className="size-5" /> {result.message}</p>
        <p className="text-[14px] text-muted">{result.leadId ? <>It is on the lead record. <Link className="font-semibold text-brand" href={`/admin/leads/${result.leadId}`}>Open the lead</Link>. </> : "Saved without a lead (no contact details were added). "}{result.enquiryCode && <>Enquiry <b>{result.enquiryCode}</b> is out to professionals. </>}</p>
        {guide.closing_script && <div className="rounded-xl bg-brand-50 p-4 text-[14px]"><p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-brand-700">Closing words</p>{guide.closing_script}</div>}
        <div className="rounded-xl bg-mist p-4">
          <p className="text-[13.5px] font-semibold">Was this guide helpful on this call?</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {[true, false].map((h) => <button key={String(h)} type="button" disabled={rated !== null} onClick={() => { setRated(h); void rateRunAction(result.runId, h, fb); }} className={cn("inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-[13px] font-semibold", rated === h ? "border-brand bg-brand text-white" : "border-line bg-white hover:border-ink")}>{h ? <ThumbsUp className="size-4" /> : <ThumbsDown className="size-4" />}{h ? "Yes" : "Not really"}</button>)}
            <input value={fb} onChange={(e) => setFb(e.target.value)} placeholder="What was missing? (optional)" className={cn(inp, "h-9 max-w-xs flex-1")} disabled={rated !== null} />
          </div>
          {rated !== null && <p className="mt-2 text-[12.5px] text-muted">Thank you - your manager sees this.</p>}
        </div>
        <button type="button" onClick={reset} className="inline-flex h-10 items-center gap-2 rounded-full bg-ink px-5 text-[13px] font-semibold text-white"><RotateCcw className="size-4" /> Next call</button>
      </div>
    );

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className={cn("space-y-4", tab === "help" && "hidden lg:block")}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><p className="eyebrow text-brand">{guide.category} · version {guide.version}</p><h2 className="font-display text-xl font-bold tracking-tight sm:text-2xl">{guide.name}</h2></div>
          <div className="flex items-center gap-3 text-[13px] text-muted"><span className="tabular-nums" aria-label="Call timer">⏱ {fmt(seconds)}</span><span className="rounded-full bg-mist px-2.5 py-1 font-semibold">{done}/{required.length} must-haves</span>{touched && <button type="button" onClick={reset} className="inline-flex items-center gap-1 font-semibold hover:text-ink"><RotateCcw className="size-3.5" /> Start over</button>}</div>
        </div>

        {flags.length > 0 && <div role="alert" className="space-y-1.5 rounded-2xl border border-sale/30 bg-sale/5 p-4">{flags.map((f, i) => <p key={i} className="flex gap-2 text-[13.5px] text-sale"><Siren className="mt-0.5 size-4 shrink-0" /> {f.note}</p>)}</div>}

        {guide.intro_script && <div className="rounded-2xl bg-night p-4 text-white"><p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-glow"><MessageSquareQuote className="size-3.5" /> Start with</p><p className="text-[14.5px] leading-relaxed">{guide.intro_script.replace(/^Say:\s*/, "")}</p></div>}

        <div className={cn(box, "p-4")}>
          <p className="mb-3 flex items-center gap-1.5 text-[13px] font-semibold"><UserRoundCheck className="size-4 text-brand" /> Who is calling?</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {([["name", "Name", "text"], ["phone", "Mobile", "tel"], ["email", "E-mail", "email"], ["city", "City", "text"]] as const).map(([k, l, t]) => (
              <label key={k} className="block text-[11px] font-medium uppercase tracking-wider text-faint">{l}{k === "name" && " *"}<input value={cust[k]} type={t} onChange={(e) => { setTouched(true); setCust((c) => ({ ...c, [k]: e.target.value })); }} className={cn(inp, "mt-1 normal-case tracking-normal")} autoComplete="off" /></label>
            ))}
          </div>
        </div>

        <ol className="space-y-3">
          {visible.map((q, n) => {
            const opts = parseOptions(q.options);
            const v = ans[q.q_key];
            const err = touched && errors[q.q_key] && (v !== undefined || q.required) ? errors[q.q_key] : null;
            const ok = !errors[q.q_key] && v !== undefined && v !== "";
            return (
              <li key={q.id} className={cn(box, "p-4", err && "border-sale/40")}>
                <div className="flex items-start gap-3">
                  <span className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold", ok ? "bg-ok text-white" : "bg-mist text-muted")}>{ok ? <Check className="size-3.5" /> : n + 1}</span>
                  <div className="min-w-0 flex-1">
                    <label htmlFor={`q-${q.q_key}`} className="block text-[14.5px] font-semibold">{q.label}{q.required ? <span className="text-sale"> *</span> : <span className="ml-1 text-[11px] font-normal text-faint">optional</span>}</label>
                    {q.say && <p className="mt-0.5 flex gap-1.5 text-[13.5px] italic text-brand-700"><Hand className="mt-0.5 size-3.5 shrink-0" />{q.say}</p>}
                    {q.help && <p className="mt-0.5 text-[12.5px] text-muted">{q.help}</p>}
                    <div className="mt-2">
                      {(q.type === "choice" || q.type === "yesno") && (
                        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={q.label}>
                          {(q.type === "yesno" ? [{ v: "yes", l: "Yes" }, { v: "no", l: "No" }] : opts).map((o) => <button key={o.v} type="button" role="radio" aria-checked={v === o.v} onClick={() => set(q.q_key, o.v)} className={cn("rounded-full border px-3.5 py-1.5 text-[13px] font-medium", v === o.v ? "border-brand bg-brand text-white" : "border-line bg-white hover:border-ink")}>{o.l}</button>)}
                        </div>
                      )}
                      {q.type === "multi" && (
                        <div className="flex flex-wrap gap-2">{opts.map((o) => { const on = Array.isArray(v) && v.includes(o.v); return <button key={o.v} type="button" aria-pressed={on} onClick={() => set(q.q_key, on ? (v as string[]).filter((x) => x !== o.v) : [...((v as string[]) ?? []), o.v])} className={cn("rounded-full border px-3.5 py-1.5 text-[13px] font-medium", on ? "border-brand bg-brand text-white" : "border-line bg-white hover:border-ink")}>{o.l}</button>; })}</div>
                      )}
                      {q.type === "textarea" && <textarea id={`q-${q.q_key}`} rows={3} value={(v as string) ?? ""} onChange={(e) => set(q.q_key, e.target.value)} className="w-full rounded-xl border border-line bg-white p-3 text-[14px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10" />}
                      {["text", "number", "phone", "email", "city"].includes(q.type) && <input id={`q-${q.q_key}`} type={q.type === "number" ? "number" : q.type === "email" ? "email" : q.type === "phone" ? "tel" : "text"} value={(v as string) ?? ""} onChange={(e) => set(q.q_key, e.target.value)} className={inp} />}
                    </div>
                    {err && <p className="mt-1.5 text-[12.5px] text-sale">{err}</p>}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>

        <div className={cn(box, "space-y-3 p-4")}>
          <label className="block text-[11px] font-medium uppercase tracking-wider text-faint">Your note for the team<textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} className="mt-1 w-full rounded-xl border border-line bg-white p-3 text-[14px] normal-case tracking-normal outline-none focus:border-brand focus:ring-4 focus:ring-brand/10" /></label>
          {result && !result.ok && <p role="alert" className="rounded-xl bg-sale/10 p-3 text-[13.5px] text-sale">{result.error}</p>}
          <div className="flex flex-wrap items-end gap-2">
            <button type="button" disabled={pending || !ready} onClick={() => submit("lead")} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-4 text-[13px] font-semibold text-white disabled:opacity-40"><Check className="size-4" /> Save to CRM</button>
            {guide.enquiry_category && <button type="button" disabled={pending || !ready} onClick={() => submit("enquiry")} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-ink px-4 text-[13px] font-semibold text-white disabled:opacity-40"><Send className="size-4" /> Create enquiry</button>}
            <label className="flex items-center gap-1.5 text-[12px] text-muted"><CalendarClock className="size-4" /><input type="datetime-local" value={cb} onChange={(e) => setCb(e.target.value)} className="h-10 rounded-xl border border-line bg-white px-2 text-[13px]" aria-label="Call back at" /></label>
            <button type="button" disabled={pending || !ready} onClick={() => submit("callback")} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink disabled:opacity-40"><Headset className="size-4" /> Book call-back</button>
            <button type="button" disabled={pending || !cust.name.trim()} onClick={() => submit("escalate")} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-sale/40 bg-white px-4 text-[13px] font-semibold text-sale hover:bg-sale/5 disabled:opacity-40"><Siren className="size-4" /> Escalate{guide.escalate_team ? ` to ${guide.escalate_team}` : ""}</button>
            <button type="button" disabled={pending} onClick={() => submit("save")} className="h-10 px-3 text-[13px] font-semibold text-muted hover:text-ink">Save notes only</button>
          </div>
          {!ready && <p className="text-[12px] text-muted">Buttons unlock when the name and every must-have ({required.length - done} left) are filled in. “Escalate” needs only a name and a way to reach them.</p>}
        </div>
      </div>

      <aside className={cn("space-y-3 lg:sticky lg:top-4 lg:self-start", tab === "ask" && "hidden lg:block")} aria-label="Answers and help">
        <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" /><input value={aq} onChange={(e) => setAq(e.target.value)} placeholder="Search answers…" className={cn(inp, "pl-9")} aria-label="Search answers" /></div>
        <div className="max-h-[70vh] space-y-2 overflow-y-auto pr-1">
          {aw.map((a) => (
            <details key={a.id} className={cn(box, "group p-3")} open={a.kind === "warning"}>
              <summary className="flex cursor-pointer list-none items-start gap-2 text-[13.5px] font-semibold"><span className={cn("mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase", KIND[a.kind]?.cls)}>{a.kind === "warning" ? <AlertTriangle className="inline size-3" /> : KIND[a.kind]?.label}</span><span className="min-w-0 flex-1">{a.title}</span></summary>
              <p className="mt-2 whitespace-pre-line text-[13.5px] text-ink/80">{a.body}</p>
              <button type="button" onClick={() => { void navigator.clipboard?.writeText(a.body); setCopied(a.id); setTimeout(() => setCopied(null), 1500); }} className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-brand"><ClipboardCopy className="size-3.5" />{copied === a.id ? "Copied" : "Copy"}</button>
            </details>
          ))}
          {!aw.length && <p className="text-[13px] text-muted">No answer matches. Use “Your note for the team” and escalate if unsure.</p>}
        </div>
      </aside>

      <div className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-white p-2 lg:hidden">
        {(["ask", "help"] as const).map((t) => <button key={t} type="button" onClick={() => setTab(t)} className={cn("h-10 flex-1 rounded-full text-[13px] font-semibold", tab === t ? "bg-ink text-white" : "text-muted")}>{t === "ask" ? "Questions" : "Answers"}</button>)}
      </div>
    </div>
  );
}
