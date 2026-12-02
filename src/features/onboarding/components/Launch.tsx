"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Check, Loader2, PartyPopper, RotateCcw } from "lucide-react";
import { media } from "@/lib/media";
import { cn } from "@/lib/utils";
import { useWizard } from "./WizardProvider";
import { submitWizardAction } from "../actions";
import type { SubmitResult } from "../types";

const TASKS = ["Registering your brand", "Designing your storefront", "Listing your first product", "Connecting your launch advisor", "Activating your 2 free months"];

/** Step 8 — the launch moment. Runs the server action while the build sequence plays. */
export function Launch() {
  const { draft, password, go, clearSaved } = useWizard();
  const router = useRouter();
  const [tick, setTick] = useState(0);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const payload = {
      ...draft,
      categoryId: draft.categoryId && draft.categoryId > 0 ? draft.categoryId : null,
      newCategory: draft.categoryId === -1 || draft.categoryId === null ? draft.newCategory : "",
    };
    submitWizardAction(payload, password).then(setResult, () =>
      setResult({ ok: false, error: "We couldn't reach the server. Check your connection — your answers are saved." }),
    );
  }, [draft, password]);

  useEffect(() => {
    if (tick >= TASKS.length) return;
    if (result && !result.ok) return;
    const t = setTimeout(() => setTick((x) => x + 1), 850);
    return () => clearTimeout(t);
  }, [tick, result]);

  const done = tick >= TASKS.length && result?.ok;
  useEffect(() => {
    if (!done || !result?.ok) return;
    const t = setTimeout(() => {
      clearSaved();
      router.push(`/store/${result.slug}?welcome=1`);
    }, 1400);
    return () => clearTimeout(t);
  }, [done, result, clearSaved, router]);

  return (
    <section className="relative isolate flex min-h-[calc(100dvh-64px)] items-center overflow-hidden bg-night py-12 text-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={media.wizard.launch} alt="" className="absolute inset-0 -z-20 size-full animate-pan object-cover opacity-30" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-night/60 via-night/80 to-night" />
      <div className="grid-lines absolute inset-0 -z-10 opacity-40" />
      <motion.div className="absolute left-1/2 top-1/2 -z-10 size-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand/30 blur-[140px]" animate={{ scale: done ? 1.4 : 1 }} transition={{ duration: 1 }} />

      <div className="wrap max-w-2xl text-center">
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mx-auto grid size-20 place-items-center rounded-3xl bg-gradient-to-br from-brand to-glow shadow-glow">
          {done ? <PartyPopper className="size-9" /> : result && !result.ok ? <RotateCcw className="size-9" /> : <Loader2 className="size-9 animate-spin" />}
        </motion.div>
        <h1 className="mt-6 font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
          {done ? (
            <>
              {draft.brandName || "Your business"} is <span className="font-serif font-normal italic text-gradient">live.</span>
            </>
          ) : result && !result.ok ? (
            "Almost there."
          ) : (
            <>
              Building <span className="font-serif font-normal italic text-gradient">{draft.brandName || "your business"}</span>…
            </>
          )}
        </h1>
        <p className="mt-2 text-white/65">{done ? "Opening your storefront…" : result && !result.ok ? "One thing needs your attention." : "This takes a few seconds. Don't close the tab."}</p>

        {result && !result.ok ? (
          <div className="mx-auto mt-8 max-w-md rounded-2xl border border-sale/40 bg-sale/10 p-5 text-left">
            <p className="text-[15px] text-white">{result.error}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {result.loginHref && (
                <a href={result.loginHref} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-ink">
                  Sign in
                </a>
              )}
              <button type="button" onClick={() => go(result.step ?? 7)} className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold ring-1 ring-white/25">
                Fix it
              </button>
            </div>
          </div>
        ) : (
          <ul className="mx-auto mt-10 max-w-md space-y-3 text-left">
            {TASKS.map((t, i) => {
              const state = i < tick ? "done" : i === tick ? "doing" : "todo";
              return (
                <motion.li
                  key={t}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: state === "todo" ? 0.4 : 1, x: 0 }}
                  transition={{ delay: i * 0.08 }}
                  className="glass flex items-center gap-3 rounded-2xl px-4 py-3"
                >
                  <span className={cn("grid size-7 place-items-center rounded-full", state === "done" ? "bg-ok" : state === "doing" ? "bg-brand" : "bg-white/10")}>
                    {state === "done" ? <Check className="size-4" strokeWidth={3} /> : state === "doing" ? <Loader2 className="size-4 animate-spin" /> : <span className="size-1.5 rounded-full bg-white/50" />}
                  </span>
                  <span className="flex-1 text-[15px] font-medium">{t}</span>
                  {state === "done" && <span className="font-mono text-[11px] text-glow">done</span>}
                </motion.li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
