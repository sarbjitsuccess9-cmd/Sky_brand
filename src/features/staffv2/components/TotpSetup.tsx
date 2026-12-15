"use client";

import { useState, useTransition } from "react";
import { beginTotpAction, confirmTotpAction, disableTotpAction } from "../actions-security";

/** Set up / turn off two-step sign-in (authenticator app). The secret is shown once; recovery codes are shown once. */
export function TotpSetup({ enabled }: { enabled: boolean }) {
  const [step, setStep] = useState<"idle" | "scan" | "done" | "off">("idle");
  const [secret, setSecret] = useState("");
  const [uri, setUri] = useState("");
  const [recovery, setRecovery] = useState<string[]>([]);
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [on, setOn] = useState(enabled);
  const [pending, start] = useTransition();
  const input = "h-10 w-full max-w-[200px] rounded-lg border border-line px-3 text-center font-mono text-[15px] tracking-[0.3em] outline-none focus:border-brand";
  const btn = "inline-flex h-10 items-center rounded-full bg-brand px-5 text-[13px] font-semibold text-white disabled:opacity-60";

  if (on && step !== "done") {
    return (
      <div className="space-y-3 text-[13px]">
        <p className="rounded-xl bg-ok/10 px-3 py-2 font-semibold text-ok">Two-step sign-in is on.</p>
        {step === "off" ? (
          <div className="space-y-2">
            <p className="text-muted">Enter a current code to turn it off.</p>
            <input value={code} onChange={(e) => setCode(e.target.value)} className={input} inputMode="numeric" aria-label="Code" />
            {err && <p className="text-sale">{err}</p>}
            <div><button className={btn} disabled={pending} onClick={() => start(async () => { const r = await disableTotpAction(code); if (r.ok) { setOn(false); setStep("idle"); setCode(""); setErr(""); } else setErr(r.error ?? "That didn't work."); })}>Turn off</button></div>
          </div>
        ) : <button className="font-semibold text-sale" onClick={() => setStep("off")}>Turn off…</button>}
      </div>
    );
  }
  if (step === "done") {
    return (
      <div className="space-y-3 text-[13px]">
        <p className="rounded-xl bg-ok/10 px-3 py-2 font-semibold text-ok">Two-step sign-in is on.</p>
        <p className="text-muted">Save these one-time recovery codes somewhere safe. Each works once if you lose your phone. We can't show them again.</p>
        <ul className="grid grid-cols-2 gap-1 rounded-xl bg-mist p-3 font-mono text-[13px]" data-testid="recovery">{recovery.map((r) => <li key={r}>{r}</li>)}</ul>
        <button className={btn} onClick={() => { setStep("idle"); setOn(true); }}>I saved them</button>
      </div>
    );
  }
  if (step === "scan") {
    return (
      <div className="space-y-3 text-[13px]">
        <p>1. In your authenticator app (Google Authenticator, Authy, 1Password…) add an account with this key.</p>
        <p className="break-all rounded-xl bg-mist px-3 py-2 font-mono text-[14px] tracking-wider" data-testid="totp-secret">{secret.match(/.{1,4}/g)?.join(" ")}</p>
        <p className="text-[12px] text-muted">On a phone you can also <a className="font-semibold text-brand" href={uri}>open it directly in the app</a>. Time-based, 6 digits.</p>
        <p>2. Type the 6-digit code it shows.</p>
        <input value={code} onChange={(e) => setCode(e.target.value)} className={input} inputMode="numeric" maxLength={7} aria-label="Code from the app" />
        {err && <p className="text-sale">{err}</p>}
        <div><button className={btn} disabled={pending || code.replace(/\s/g, "").length < 6} onClick={() => start(async () => { const r = await confirmTotpAction(code); if (r.ok) { setRecovery(r.recovery); setStep("done"); setCode(""); setErr(""); } else setErr(r.error); })}>Turn on</button></div>
      </div>
    );
  }
  return (
    <div className="space-y-3 text-[13px]">
      <p className="text-muted">Add a second step at sign-in: a 6-digit code from your phone. Senior positions are asked to do this.</p>
      {err && <p className="text-sale">{err}</p>}
      <button className={btn} disabled={pending} onClick={() => start(async () => { const r = await beginTotpAction(); if (r.ok) { setSecret(r.secret); setUri(r.uri); setStep("scan"); setErr(""); } else setErr(r.error); })}>Set up two-step sign-in</button>
    </div>
  );
}
