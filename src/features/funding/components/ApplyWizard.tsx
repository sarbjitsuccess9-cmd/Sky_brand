"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, FileUp, Loader2, Lock, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatINR } from "@/lib/format";
import { submitApplicationAction } from "../actions";
import { BUSINESS_TYPES, PURPOSES, type FundingView } from "../types";
import { useFundingAction } from "./hooks";
import { btnBase, inputBase, THEMES, type Theme } from "./theme";

const STEPS = ["Loan", "Business", "Transactions", "Your details", "Review"];

export function ApplyWizard({ view, theme, productId, onCancel }: { view: FundingView; theme: Theme; productId?: number; onCancel: () => void }) {
  const t = THEMES[theme];
  const form = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState<"statement" | "figures">("statement");
  const [purpose, setPurpose] = useState(PURPOSES[0]!);
  const [summary, setSummary] = useState<{ amount: string; tenure: string; purpose: string; business: string; phone: string; email: string; aadhaar: string; pan: string } | null>(null);
  const [consent, setConsent] = useState(false);
  const [run, pending] = useFundingAction(submitApplicationAction);
  const product = view.products.find((p) => p.id === productId);
  const p = view.prefill;

  const stepEl = (i: number) => form.current?.querySelector<HTMLElement>(`[data-step="${i}"]`) ?? null;
  const valid = (i: number) => {
    const el = stepEl(i);
    if (!el) return true;
    const fields = [...el.querySelectorAll<HTMLInputElement>("input,select,textarea")];
    const bad = fields.find((f) => !f.checkValidity());
    if (bad) {
      setStep(i);
      requestAnimationFrame(() => bad.reportValidity());
      return false;
    }
    if (i === 2 && mode === "figures") {
      const missing = fields.filter((f) => f.name.startsWith("turnover_") && !f.name.includes("label") && f.value.trim() === "");
      if (missing.length) {
        missing[0]!.setCustomValidity("Enter this month's turnover (0 if none).");
        missing[0]!.reportValidity();
        missing[0]!.addEventListener("input", () => missing[0]!.setCustomValidity(""), { once: true });
        return false;
      }
    }
    if (i === 2 && mode === "statement") {
      const f = fields.find((x) => x.name === "bank_statement");
      if (!f?.files?.length) {
        f?.setCustomValidity("Choose your bank statement (PDF or photo).");
        f?.reportValidity();
        f?.addEventListener("change", () => f.setCustomValidity(""), { once: true });
        return false;
      }
    }
    if (i === 3) {
      const a = fields.find((x) => x.name === "aadhaar");
      if (a && a.value.replace(/\D/g, "").length !== 12) {
        a.setCustomValidity("Aadhaar must be exactly 12 digits.");
        a.reportValidity();
        a.addEventListener("input", () => a.setCustomValidity(""), { once: true });
        return false;
      }
    }
    return true;
  };
  const read = (name: string) => (form.current?.elements.namedItem(name) as HTMLInputElement | null)?.value ?? "";
  const next = () => {
    if (!valid(step)) return;
    if (step === 3) {
      const ad = read("aadhaar").replace(/\D/g, "");
      setSummary({
        amount: formatINR(Number(read("amount").replace(/[,\s₹]/g, ""))),
        tenure: `${read("tenure")} months`,
        purpose: read("purpose") === "Other" ? read("purpose_other") || "Other" : read("purpose"),
        business: `${read("business_name")}, ${read("city")}`,
        phone: read("phone"),
        email: read("email"),
        aadhaar: `XXXX XXXX ${ad.slice(-4)}`,
        pan: `XXXXXX${read("pan").toUpperCase().slice(-4)}`,
      });
    }
    setStep(step + 1);
  };
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    for (let i = 0; i < 4; i++) if (!valid(i)) return;
    if (!consent) return;
    run(new FormData(e.currentTarget));
  };

  const lab = cn("mb-1.5 block text-[12.5px] font-semibold", t.text);
  const hint = cn("mt-1 block text-[12px]", t.muted);
  const inp = cn(inputBase, t.input);

  return (
    <form ref={form} onSubmit={submit} noValidate className={cn("overflow-hidden", t.card)}>
      <div className={cn("flex items-center gap-1.5 border-b px-4 py-3 sm:px-6", t.line)}>
        {STEPS.map((s, i) => (
          <div key={s} className="flex flex-1 items-center gap-2">
            <span className={cn("grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold", i <= step ? t.dotOn : t.dot)}>{i + 1}</span>
            <span className={cn("hidden text-[12px] font-semibold sm:block", i === step ? t.text : t.muted)}>{s}</span>
            {i < STEPS.length - 1 && <span className={cn("h-px flex-1", i < step ? "bg-current opacity-40" : "bg-current opacity-10")} />}
          </div>
        ))}
      </div>

      <div className="p-4 sm:p-6">
        {/* 1 · Loan */}
        <div data-step={0} hidden={step !== 0} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <h3 className={cn("font-display text-[18px] font-bold", t.text)}>What do you need the money for?</h3>
            <p className={cn("text-[13px]", t.muted)}>An indicative amount is fine — the lender confirms the final offer.</p>
          </div>
          <label className="block">
            <span className={lab}>Loan type</span>
            <select name="product_id" defaultValue={productId ?? ""} className={inp}>
              <option value="">Not sure yet</option>
              {view.products.map((x) => (
                <option key={x.id} value={x.id}>{x.title}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={lab}>Purpose</span>
            <select name="purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)} className={inp} required>
              {PURPOSES.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {purpose === "Other" && (
            <label className="block sm:col-span-2">
              <span className={lab}>Tell us more</span>
              <input name="purpose_other" maxLength={150} required className={inp} placeholder="e.g. buy a delivery van" />
            </label>
          )}
          <label className="block">
            <span className={lab}>Amount you need (₹)</span>
            <input name="amount" inputMode="numeric" required pattern="[0-9,\s₹]{5,14}" defaultValue={product ? String(product.min_amount) : ""} className={inp} placeholder="e.g. 500000" />
            <span className={hint}>{product ? `${product.title}: about ${formatINR(product.min_amount)} to ${formatINR(product.max_amount)} (indicative)` : "Between ₹10,000 and ₹10 crore"}</span>
          </label>
          <label className="block">
            <span className={lab}>Repay over (months)</span>
            <input name="tenure" type="number" min={3} max={120} required defaultValue={product ? product.min_tenure + Math.round((product.max_tenure - product.min_tenure) / 2) : 12} className={inp} />
          </label>
        </div>

        {/* 2 · Business */}
        <div data-step={1} hidden={step !== 1} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <h3 className={cn("font-display text-[18px] font-bold", t.text)}>Tell us about your business</h3>
          </div>
          <label className="block">
            <span className={lab}>Business / shop name</span>
            <input name="business_name" required maxLength={200} defaultValue={p.business} className={inp} />
          </label>
          <label className="block">
            <span className={lab}>Business type</span>
            <select name="business_type" required defaultValue={BUSINESS_TYPES[0]} className={inp}>
              {BUSINESS_TYPES.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={lab}>Years in business</span>
            <input name="years" type="number" min={0} max={100} step="0.5" required defaultValue={p.years} className={inp} placeholder="e.g. 2" />
          </label>
          <label className="block">
            <span className={lab}>City</span>
            <input name="city" required maxLength={100} defaultValue={p.city} className={inp} />
          </label>
        </div>

        {/* 3 · Transactions */}
        <div data-step={2} hidden={step !== 2} className="space-y-4">
          <div>
            <h3 className={cn("font-display text-[18px] font-bold", t.text)}>Your last 6 months&apos; transactions</h3>
            <p className={cn("text-[13px]", t.muted)}>Lenders look at your money coming in. Share it whichever way is easier.</p>
          </div>
          <div className={cn("inline-flex rounded-full p-1", t.soft)}>
            {([["statement", "Upload bank statement"], ["figures", "Enter monthly turnover"]] as const).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setMode(k)} className={cn("rounded-full px-4 py-1.5 text-[13px] font-semibold transition", mode === k ? cn(t.btn) : t.muted)}>
                {l}
              </button>
            ))}
          </div>
          <div hidden={mode !== "statement"}>
            <label className="block">
              <span className={lab}>Bank statement (PDF or photo, up to 10 MB)</span>
              <input name="bank_statement" type="file" accept="application/pdf,image/*" className={cn(inp, "h-auto py-2.5 file:mr-3 file:rounded-full file:border-0 file:bg-current/10 file:px-3 file:py-1 file:text-[12px] file:font-semibold")} />
              <span className={hint}>The last 6 months, from your main business account.</span>
            </label>
          </div>
          <div hidden={mode !== "figures"} className="grid gap-3 sm:grid-cols-3">
            {view.turnoverMonths.map((m, i) => (
              <label key={m} className="block">
                <span className={lab}>{m} (₹)</span>
                <input type="hidden" name={`turnover_label_${i + 1}`} value={m} />
                <input name={`turnover_${i + 1}`} inputMode="numeric" pattern="[0-9,\s]*" disabled={mode !== "figures"} className={inp} placeholder="Total sales / money in" />
              </label>
            ))}
          </div>
          <label className="block">
            <span className={lab}>Latest income tax return (ITR) — optional</span>
            <input name="itr" type="file" accept="application/pdf,image/*" className={cn(inp, "h-auto py-2.5 file:mr-3 file:rounded-full file:border-0 file:bg-current/10 file:px-3 file:py-1 file:text-[12px] file:font-semibold")} />
            <span className={hint}>It helps the lender offer more, but you can skip it.</span>
          </label>
        </div>

        {/* 4 · Details */}
        <div data-step={3} hidden={step !== 3} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <h3 className={cn("font-display text-[18px] font-bold", t.text)}>How can we reach you, and who are you?</h3>
            <p className={cn("flex items-center gap-1.5 text-[13px]", t.muted)}>
              <Lock className="size-3.5" /> Aadhaar and PAN are encrypted. Our team only ever sees the last 4 characters.
            </p>
          </div>
          <label className="block">
            <span className={lab}>Mobile number</span>
            <input name="phone" inputMode="tel" required pattern="[6-9][0-9]{9}" maxLength={10} defaultValue={p.phone} className={inp} placeholder="10-digit number" />
            <span className={hint}>Our agent will call this number.</span>
          </label>
          <label className="block">
            <span className={lab}>Email</span>
            <input name="email" type="email" required maxLength={190} defaultValue={p.email} className={inp} />
          </label>
          <label className="block">
            <span className={lab}>Aadhaar number</span>
            <input name="aadhaar" inputMode="numeric" required autoComplete="off" maxLength={14} pattern="[0-9 ]{12,14}" className={cn(inp, "tracking-widest")} placeholder="1234 5678 9012" />
          </label>
          <label className="block">
            <span className={lab}>PAN</span>
            <input name="pan" required autoComplete="off" maxLength={10} pattern="[A-Za-z]{5}[0-9]{4}[A-Za-z]" className={cn(inp, "uppercase tracking-widest")} placeholder="ABCDE1234F" />
          </label>
        </div>

        {/* 5 · Review */}
        <div data-step={4} hidden={step !== 4} className="space-y-4">
          <h3 className={cn("font-display text-[18px] font-bold", t.text)}>Check and send</h3>
          {summary && (
            <dl className={cn("grid gap-x-6 gap-y-2.5 rounded-xl p-4 text-[13.5px] sm:grid-cols-2", t.soft)}>
              {([["Loan", `${summary.amount} over ${summary.tenure}`], ["Purpose", summary.purpose], ["Business", summary.business], ["Phone", summary.phone], ["Email", summary.email], ["Aadhaar", summary.aadhaar], ["PAN", summary.pan]] as const).map(([k, v]) => (
                <div key={k}>
                  <dt className={cn("text-[11.5px] font-semibold uppercase tracking-wider", t.muted)}>{k}</dt>
                  <dd className={cn("font-semibold", t.text)}>{v}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className={cn("flex gap-3 rounded-xl border p-4 text-[13px] leading-relaxed", t.line, t.muted)}>
            <ShieldCheck className={cn("mt-0.5 size-5 shrink-0", t.accent)} />
            <p>
              <strong className={t.text}>Your privacy.</strong> We use these details only to check your eligibility and to share your application with lending partners you can be matched with. Aadhaar and PAN are stored encrypted and masked
              everywhere; documents are visible only to the Sky funding team and the lender handling your file. We never sell your data. You can withdraw your application at any time.
            </p>
          </div>
          <label className="flex cursor-pointer items-start gap-3 text-[13.5px]">
            <input type="checkbox" name="consent" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--color-brand,#1463ff)]" />
            <span className={t.text}>I agree that Sky Brand and its lending partners may contact me and review the details and documents I&apos;ve shared, to assess my loan application.</span>
          </label>
        </div>
      </div>

      <div className={cn("flex items-center justify-between gap-3 border-t px-4 py-3 sm:px-6", t.line)}>
        <button type="button" onClick={() => (step === 0 ? onCancel() : setStep(step - 1))} className={cn(btnBase, t.btn2, "h-10")}>
          <ArrowLeft className="size-4" /> {step === 0 ? "Cancel" : "Back"}
        </button>
        {step < 4 ? (
          <button type="button" onClick={next} className={cn(btnBase, t.btn)}>
            Continue <ArrowRight className="size-4" />
          </button>
        ) : (
          <button type="submit" disabled={!consent || pending} className={cn(btnBase, t.btn)}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <FileUp className="size-4" />} Send my application
          </button>
        )}
      </div>
    </form>
  );
}
