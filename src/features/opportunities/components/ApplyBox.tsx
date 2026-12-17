"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, Lock, Paperclip } from "lucide-react";
import { Field, Input, Textarea } from "@/components/ui/Form";
import { applyAction } from "../actions";
import { useAct } from "./useAct";
import { CopyLink } from "./CopyLink";

export function ApplyBox({ jobId, title, company, hireMode, ownerKind, flagship }: { jobId: number; title: string; company: string; hireMode: "sky" | "direct"; ownerKind: "sky" | "entrepreneur"; flagship?: boolean }) {
  const [signedIn, setSignedIn] = useState<{ name: string; email: string; role: string } | null>(null);
  const [fileName, setFileName] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const path = usePathname();
  const [state, action, pending] = useAct(applyAction);
  useEffect(() => {
    if (!/(?:^|;\s*)sky_u=/.test(document.cookie)) return;
    fetch("/api/me", { cache: "no-store" }).then((r) => r.json()).then((d) => {
      const s = d?.session;
      if (s && s.role !== "admin") {
        setSignedIn({ name: s.name || "", email: s.email || "", role: s.role });
        const f = formRef.current;
        if (f) {
          const n = f.elements.namedItem("name") as HTMLInputElement | null;
          const e = f.elements.namedItem("email") as HTMLInputElement | null;
          if (n && !n.value) n.value = s.name || "";
          if (e && !e.value) e.value = s.email || "";
        }
      }
    }).catch(() => undefined);
  }, []);

  if (state?.ok) {
    const guestLink = state.token ? `${window.location.origin}/opportunities/track/${state.token}` : null;
    return (
      <div className="rounded-3xl border border-ok/30 bg-ok/5 p-6" role="status">
        <CheckCircle2 className="size-8 text-ok" />
        <h2 className="mt-3 font-display text-xl font-bold">You&apos;re in the queue</h2>
        <p className="mt-1 text-[14px] text-ink/75">
          {hireMode === "sky" ? "Sky HR reviews every application first, then shares the best fits with the company." : `${company} will review your application.`} We&apos;ll tell you at every step.
        </p>
        {guestLink ? (
          <>
            <p className="mt-4 text-[13px] font-semibold">Your private link</p>
            <p className="text-[12.5px] text-muted">Use it to follow your application and message the team. We also e-mailed it to you. Anyone with this link can see your status, so keep it to yourself.</p>
            <CopyLink url={guestLink} />
          </>
        ) : (
          <Link href="/opportunities/mine" className="mt-4 inline-flex h-11 items-center rounded-full bg-brand px-5 text-sm font-semibold text-white">Follow it in My applications</Link>
        )}
      </div>
    );
  }
  return (
    <form ref={formRef} action={action} className="space-y-4 rounded-3xl border border-line bg-white p-5 shadow-card sm:p-6" aria-label={`Apply for ${title}`}>
      <div>
        <h2 className="font-display text-xl font-bold tracking-tight">{flagship ? "Send your open application" : "Apply for this role"}</h2>
        <p className="mt-0.5 text-[13px] text-muted">
          {signedIn ? `Applying as ${signedIn.name || signedIn.email}.` : "No account needed. You can also "}
          {!signedIn && <Link href={`/login?next=${encodeURIComponent(path || "/opportunities")}`} className="font-semibold text-brand">sign in</Link>}
          {!signedIn && " to track it with your account."}
        </p>
      </div>
      <input type="hidden" name="job_id" value={jobId} />
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {state?.error && <p role="alert" className="rounded-xl bg-sale/10 px-3.5 py-2.5 text-[13.5px] text-sale">{state.error}</p>}
      <Field label="Full name" htmlFor="ap-name"><Input id="ap-name" name="name" required autoComplete="name" maxLength={120} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="E-mail" htmlFor="ap-email"><Input id="ap-email" name="email" type="email" required autoComplete="email" maxLength={160} /></Field>
        <Field label="Mobile (optional)" htmlFor="ap-phone"><Input id="ap-phone" name="phone" type="tel" autoComplete="tel" maxLength={30} /></Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your city" htmlFor="ap-city"><Input id="ap-city" name="city" autoComplete="address-level2" maxLength={80} /></Field>
        <Field label="Years of experience" htmlFor="ap-exp"><Input id="ap-exp" name="experience_years" type="number" min={0} max={60} step="0.5" inputMode="decimal" /></Field>
      </div>
      <Field label="One line about you" hint="For example: Retail sales executive, 4 years, Pune" htmlFor="ap-head"><Input id="ap-head" name="headline" maxLength={160} /></Field>
      <Field label="Why this role? (optional)" htmlFor="ap-cover"><Textarea id="ap-cover" name="cover_note" maxLength={3000} rows={4} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Expected pay (optional)" htmlFor="ap-pay"><Input id="ap-pay" name="expected_pay" maxLength={60} placeholder="₹25,000 / month" /></Field>
        <Field label="Notice period (days)" htmlFor="ap-notice"><Input id="ap-notice" name="notice_days" type="number" min={0} max={365} inputMode="numeric" /></Field>
      </div>
      <Field label="Portfolio or profile link (optional)" htmlFor="ap-url"><Input id="ap-url" name="portfolio_url" type="url" placeholder="https://" maxLength={240} /></Field>
      <div>
        <label htmlFor="ap-cv" className="mb-1.5 block text-[13px] font-medium">Your CV (PDF, DOC or DOCX, up to 5 MB)</label>
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-line px-3.5 py-3 text-[14px] hover:border-brand">
          <Paperclip className="size-4 text-brand" />
          <span className="min-w-0 flex-1 truncate">{fileName || "Choose a file"}</span>
          <input id="ap-cv" name="resume" type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="sr-only" onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")} />
        </label>
        <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-muted"><Lock className="size-3.5" /> Stored privately. Only {hireMode === "sky" ? "Sky HR" : ownerKind === "sky" ? "Sky HR" : `${company}`}{hireMode === "sky" && ownerKind === "entrepreneur" ? ` and, once shortlisted, ${company}` : ""} can open it.</p>
      </div>
      <label className="flex items-start gap-2.5 text-[13px] text-ink/80">
        <input type="checkbox" name="consent" required className="mt-0.5 size-4 accent-brand" />
        <span>I agree that Sky Brand{ownerKind === "entrepreneur" ? ` and ${company}` : ""} may use these details to process my application. <Link href="/legal/privacy" className="font-semibold text-brand">Privacy policy</Link></span>
      </label>
      <button disabled={pending} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand text-[15px] font-semibold text-white shadow-glow transition hover:bg-brand-600 disabled:opacity-60">
        {pending && <Loader2 className="size-4 animate-spin" />} Send application
      </button>
    </form>
  );
}
