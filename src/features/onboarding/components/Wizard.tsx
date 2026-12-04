"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Eye, Loader2, Rocket, X } from "lucide-react";
import { Mark } from "@/components/layout/Logo";
import { Sheet } from "@/components/ui/Interactive";
import { cn } from "@/lib/utils";
import { WizardProvider, useWizard } from "./WizardProvider";
import { StepBrand, StepIdea, StepIntro, StepWhere, type ModuleLite } from "./StepsA";
import { ErrorNote, StepAbout, StepContact, StepPlatform, StepProduct, type CategoryLite } from "./StepsB";
import { LivePreview } from "./LivePreview";
import { Launch } from "./Launch";
import { saveGeneratedLogoAction } from "../actions";
import { STEP_NAMES } from "../data";
import type { WizardDraft } from "../types";
import type { PublicRole } from "@/features/auth/userTypes";
import { ProgramNotice } from "@/features/programs/components/ProgramNotice";
import { alreadyRegistered } from "@/features/programs/programs";

type Props = {
  modules: ModuleLite[];
  categories: CategoryLite[];
  signedIn: { name: string; email: string } | null;
  initialType: { key: string; id: number; name: string; category: string | null } | null;
  resume: boolean;
  existingProgram?: PublicRole | null;
};

export function Wizard(props: Props) {
  return (
    <WizardProvider initialType={props.initialType} resume={props.resume} signedIn={Boolean(props.signedIn)}>
      <WizardShell {...props} />
    </WizardProvider>
  );
}

function validate(d: WizardDraft, step: number, signedIn: boolean, password: string): string | null {
  switch (step) {
    case 1:
      return !d.ideaName.trim() && !d.typeKey ? "Name your idea or pick a business type to continue." : null;
    case 2:
      if (d.brandName.trim().length < 2) return "Give your brand a name (at least 2 letters).";
      if (d.logoKind === "upload" && !d.logoUrl) return "Upload your logo — or let us design one for you.";
      return null;
    case 3:
      return !d.state ? "Choose your state or region." : null;
    case 4:
      return d.platforms.length === 0 ? "Pick at least one way your business works." : null;
    case 5:
      if (d.skipProduct) return null;
      if (!d.productName.trim()) return "Name your first product — or choose “I'll add products later”.";
      if (!(Number(d.productPrice) > 0)) return "Add a price for your product.";
      if (!(d.categoryId && d.categoryId > 0) && !d.newCategory.trim()) return "Pick a category or create your own.";
      return null;
    case 7:
      if (signedIn) return null;
      if (d.name.trim().length < 2) return "Tell us your full name.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) return "Enter a valid email address.";
      if (!/^[0-9+\s-]{8,15}$/.test(d.mobile.trim())) return "Enter a valid mobile number.";
      if (password.length < 8) return "Choose a password with at least 8 characters.";
      return null;
    default:
      return null;
  }
}

function WizardShell({ modules, categories, signedIn, existingProgram }: Props) {
  const { draft, ready, go, update, direction, password } = useWizard();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const step = draft.step;
  const catName = draft.categoryId && draft.categoryId > 0 ? categories.find((c) => c.id === draft.categoryId)?.name : draft.newCategory;

  async function next() {
    const problem = validate(draft, step, Boolean(signedIn), password);
    if (problem) return setError(problem);
    setError(null);
    if (step === 2 && (draft.logoKind === "generated" || !draft.logoKind) && !draft.logoUrl) {
      setBusy(true);
      const res = await saveGeneratedLogoAction(draft.brandName, draft.logoStyle);
      setBusy(false);
      if (res.ok) update({ logoUrl: res.url, logoKind: "generated" });
    }
    go(step + 1);
  }

  if (!ready) {
    return (
      <div className="grid min-h-dvh place-items-center bg-night">
        <Mark className="size-14 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-mist">
      {/* Top bar */}
      <header className="sticky top-0 z-40 border-b border-line bg-white/85 pt-safe backdrop-blur-xl">
        <div className="wrap flex h-16 items-center gap-4">
          <Link href="/you" className="flex items-center gap-2.5" aria-label="Back to Sky Brand">
            <Mark className="size-9" />
            <span className="hidden leading-none sm:block">
              <span className="block font-display text-[15px] font-extrabold tracking-tight">Business Engine</span>
              <span className="text-[11px] text-muted">by Sky Brand</span>
            </span>
          </Link>
          {step >= 1 && step <= 7 && (
            <ol className="mx-auto hidden flex-1 items-center justify-center gap-1.5 md:flex" aria-label="Progress">
              {STEP_NAMES.slice(1, 8).map((name, i) => {
                const n = i + 1;
                return (
                  <li key={name}>
                    <button
                      type="button"
                      onClick={() => n < step && go(n)}
                      disabled={n >= step}
                      className={cn(
                        "flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold transition",
                        n === step ? "bg-ink text-white" : n < step ? "text-brand hover:bg-brand-50" : "text-faint",
                      )}
                    >
                      <span className={cn("grid size-5 place-items-center rounded-full text-[10px]", n === step ? "bg-white/20" : n < step ? "bg-brand text-white" : "bg-mist")}>{n}</span>
                      {name}
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
          <div className="ml-auto flex items-center gap-2">
            {step >= 1 && step <= 7 && (
              <button type="button" onClick={() => setPreviewOpen(true)} className="flex h-9 items-center gap-1.5 rounded-full bg-mist px-3 text-[13px] font-semibold lg:hidden">
                <Eye className="size-4" /> Preview
              </button>
            )}
            <Link href="/you" className="flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-muted hover:bg-mist hover:text-ink">
              <X className="size-4" /> <span className="hidden sm:inline">Save &amp; exit</span>
            </Link>
          </div>
        </div>
        {step >= 1 && step <= 7 && (
          <div className="h-1 bg-mist md:hidden">
            <motion.div className="h-full bg-gradient-to-r from-brand to-glow" animate={{ width: `${(step / 7) * 100}%` }} />
          </div>
        )}
      </header>

      {existingProgram && (
        <div className="wrap pt-4">
          <ProgramNotice message={alreadyRegistered(existingProgram)} loginHref={`/login?as=${existingProgram}`} switchHref="/programs" />
        </div>
      )}
      {step === 0 && <StepIntro signedInName={signedIn?.name} />}
      {step === 8 && <Launch />}

      {step >= 1 && step <= 7 && (
        <>
          <div className="wrap grid gap-8 pb-36 pt-8 lg:grid-cols-[minmax(0,1fr)_420px] lg:pb-32 xl:grid-cols-[minmax(0,1fr)_460px]">
            <div className="min-w-0">
              <AnimatePresence mode="wait" custom={direction} initial={false}>
                <motion.div
                  key={step}
                  custom={direction}
                  initial={{ opacity: 0, x: direction * 40 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: direction * -40 }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                >
                  {step === 1 && <StepIdea modules={modules} />}
                  {step === 2 && <StepBrand />}
                  {step === 3 && <StepWhere />}
                  {step === 4 && <StepPlatform />}
                  {step === 5 && <StepProduct categories={categories} />}
                  {step === 6 && <StepAbout />}
                  {step === 7 && <StepContact signedIn={signedIn} />}
                </motion.div>
              </AnimatePresence>
            </div>
            <aside className="hidden lg:block">
              <div className="sticky top-24">
                <LivePreview categoryName={catName} />
                <p className="mt-3 text-center text-[12px] text-muted">Everything saves as you go — close the tab and come back any time.</p>
              </div>
            </aside>
          </div>

          {/* Action bar */}
          <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/90 pb-safe backdrop-blur-xl">
            <div className="wrap flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">{error && <ErrorNote message={error} onClose={() => setError(null)} />}</div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => go(step - 1)} className="flex h-12 items-center gap-2 rounded-full px-5 text-sm font-semibold text-muted transition hover:bg-mist hover:text-ink">
                  <ArrowLeft className="size-4" /> Back
                </button>
                <button
                  type="button"
                  onClick={next}
                  disabled={busy}
                  className={cn(
                    "group flex h-12 flex-1 items-center justify-center gap-2 rounded-full px-7 text-[15px] font-semibold text-white transition active:scale-[0.98] sm:flex-none",
                    step === 7 ? "bg-gradient-to-r from-brand to-glow shadow-glow" : "bg-ink hover:bg-brand",
                  )}
                >
                  {busy ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : step === 7 ? (
                    <>
                      <Rocket className="size-4" /> Launch my business
                    </>
                  ) : (
                    <>
                      Continue <ArrowRight className="size-4 transition group-hover:translate-x-1" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <Sheet open={previewOpen} onClose={() => setPreviewOpen(false)} title="Your storefront so far" side="bottom">
            <div className="p-4">
              <LivePreview categoryName={catName} />
            </div>
          </Sheet>
        </>
      )}
    </div>
  );
}
