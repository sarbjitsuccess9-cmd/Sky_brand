"use client";

import { useState } from "react";
import { Play } from "lucide-react";
import { exampleForPlan } from "../engine/describe";
import type { Template } from "../engine/templates";
import { I18nProvider, LanguagePicker, type Lang } from "../i18n";
import { TemplateDemo } from "./TemplateDemo";

/** Ready plans for the upgrade preview: tap one to watch a sample team earn. */
export function PreviewTemplates({ templates, lang = "en" }: { templates: Template[]; lang?: Lang }) {
  const [t, setT] = useState<Template | null>(null);
  return (
    <I18nProvider initial={lang}>
      <div className="mb-3"><LanguagePicker className="w-fit" /></div>
      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
        {templates.map((x) => (
          <button key={x.slug} type="button" onClick={() => setT(x)} className="rounded-2xl border border-line bg-white p-4 text-left transition hover:-translate-y-0.5 hover:shadow-lift">
            <b className="font-display text-[16px]">{x.name}</b>
            <p className="mt-1 text-[13.5px] text-muted">{x.summary}</p>
            <p className="mt-2 rounded-lg bg-mist px-2.5 py-1.5 text-[12.5px] font-medium">{exampleForPlan(x.plan)[0]}</p>
            <span className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-bold text-brand"><Play className="size-3.5" /> Watch it work</span>
          </button>
        ))}
      </div>
      <TemplateDemo template={t} fallback={[]} onClose={() => setT(null)} />
    </I18nProvider>
  );
}
