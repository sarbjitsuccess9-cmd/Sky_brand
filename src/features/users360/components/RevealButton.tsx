"use client";

import { useEffect, useState, useTransition } from "react";
import { Check, Copy, Eye, EyeOff, Loader2, ShieldAlert } from "lucide-react";
import { revealAction } from "../actions";
import { cn } from "@/lib/utils";

const REASONS = ["Verifying KYC / documents", "Customer asked on a call", "Dispute or complaint", "Fraud or safety check", "Support case", "Legal / compliance request"];

/** Shows a masked value; "Reveal" asks for a reason, writes the audit line on the server, then shows the real value for 30 seconds. */
export function RevealButton({ role, id, rkey, extra, masked, label = "Reveal", className }: { role: string; id: number; rkey: string; extra?: number; masked?: string; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(REASONS[0]!);
  const [other, setOther] = useState("");
  const [value, setValue] = useState<{ v: string; kind: "text" | "file" } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!value) return;
    const t = setTimeout(() => setValue(null), 30_000);
    return () => clearTimeout(t);
  }, [value]);

  const go = () =>
    start(async () => {
      setErr(null);
      const r = await revealAction(role, id, rkey, reason === "Other" ? other : reason, extra);
      if (r.ok && r.value) {
        setValue({ v: r.value, kind: r.kind ?? "text" });
        setOpen(false);
      } else setErr(r.message ?? "Could not reveal.");
    });

  if (value)
    return (
      <span className={cn("inline-flex flex-wrap items-center gap-1.5", className)}>
        {value.kind === "file" ? (
          <a href={value.v} target="_blank" rel="noreferrer" className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[12px] font-semibold text-brand-700 hover:underline">Open file</a>
        ) : (
          <code className="break-all rounded bg-mist px-1.5 py-0.5 font-mono text-[12.5px] text-ink">{value.v}</code>
        )}
        {value.kind === "text" && (
          <button type="button" aria-label="Copy" className="grid size-6 place-items-center rounded-full text-muted hover:bg-mist hover:text-ink" onClick={() => { void navigator.clipboard?.writeText(value.v); setCopied(true); setTimeout(() => setCopied(false), 1200); }}>
            {copied ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />}
          </button>
        )}
        <button type="button" aria-label="Hide" className="grid size-6 place-items-center rounded-full text-muted hover:bg-mist hover:text-ink" onClick={() => setValue(null)}>
          <EyeOff className="size-3.5" />
        </button>
      </span>
    );

  return (
    <span className={cn("inline-flex flex-wrap items-center gap-1.5", className)}>
      {masked !== undefined && <span className="font-mono text-[12.5px] text-ink">{masked}</span>}
      {!open && (
        <button type="button" onClick={() => setOpen(true)} className="inline-flex h-6 items-center gap-1 rounded-full border border-line bg-white px-2 text-[11px] font-semibold text-muted hover:border-ink hover:text-ink">
          <Eye className="size-3" /> {label}
        </button>
      )}
      {open && (
        <span className="flex w-full max-w-sm flex-col gap-1.5 rounded-xl border border-warn/30 bg-warn/5 p-2.5">
          <span className="flex items-center gap-1.5 text-[11.5px] font-medium text-warn"><ShieldAlert className="size-3.5" /> This is recorded in the admin trail.</span>
          <select value={reason} onChange={(e) => setReason(e.target.value)} className="h-8 rounded-lg border border-line bg-white px-2 text-[12.5px]" aria-label="Reason">
            {REASONS.map((r) => <option key={r}>{r}</option>)}
            <option>Other</option>
          </select>
          {reason === "Other" && <input value={other} onChange={(e) => setOther(e.target.value)} placeholder="Reason" maxLength={200} className="h-8 rounded-lg border border-line bg-white px-2 text-[12.5px]" />}
          {err && <span className="text-[12px] text-sale">{err}</span>}
          <span className="flex gap-1.5">
            <button type="button" disabled={pending || (reason === "Other" && other.trim().length < 3)} onClick={go} className="inline-flex h-7 items-center gap-1 rounded-full bg-ink px-3 text-[12px] font-semibold text-white disabled:opacity-50">
              {pending && <Loader2 className="size-3 animate-spin" />} Show
            </button>
            <button type="button" onClick={() => setOpen(false)} className="h-7 rounded-full px-2.5 text-[12px] font-medium text-muted hover:bg-mist">Cancel</button>
          </span>
        </span>
      )}
    </span>
  );
}
