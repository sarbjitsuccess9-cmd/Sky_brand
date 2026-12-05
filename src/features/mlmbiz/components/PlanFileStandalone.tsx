"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Plan } from "../engine/types";
import { I18nProvider, LanguagePicker, useT, type Lang } from "../i18n";
import { saveDraftAction } from "../actions";
import { PlanFileStudio } from "./PlanFileStudio";

function Inner({ canUse, currentPlan }: { canUse: boolean; currentPlan: Plan | null }) {
  const router = useRouter();
  const { t } = useT();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const use = (plan: Plan) =>
    start(async () => {
      setErr(null);
      const r = await saveDraftAction({ step: 3, plan, templateSlug: null });
      if (!r?.ok) return setErr(r?.error ?? "Could not save.");
      router.push("/engine/mlm");
    });
  return (
    <div className="space-y-3">
      <LanguagePicker className="w-fit" />
      {!canUse && <p className="rounded-2xl bg-amber-50 p-3 text-[13.5px] text-amber-900">{t("sk.noDraft")}</p>}
      {err && <p role="alert" className="rounded-xl border border-sale/30 bg-sale/5 px-4 py-3 text-sm text-sale">{err}</p>}
      <PlanFileStudio currentPlan={currentPlan} onUse={canUse && !pending ? use : undefined} />
    </div>
  );
}

/** Stand-alone page version of the plan-file studio: "Use this plan" saves it as the programme draft. */
export function PlanFileStandalone({ lang, canUse, currentPlan }: { lang: Lang; canUse: boolean; currentPlan: Plan | null }) {
  return <I18nProvider initial={lang}><Inner canUse={canUse} currentPlan={currentPlan} /></I18nProvider>;
}
