import { notFound } from "next/navigation";
import { Gauge, Route, Search } from "lucide-react";
import { flag } from "@/features/admin/flags";
import { getSession } from "@/lib/session";
import { query } from "@/lib/db";
import { buildMetadata } from "@/features/seo/metadata";
import { JsonLd, breadcrumbLd } from "@/features/seo/jsonld";
import { listBusinessTypes, listSectors } from "@/features/ventures/queries";
import { AutomateWizard } from "@/features/ventures/components/AutomateWizard";
import { VentureArt } from "@/features/ventures/components/art";
import type { AutoQuestion } from "@/features/ventures/lib";

export const metadata = buildMetadata({
  title: "Automate my business",
  description: "Already running a business? Answer a short, guided questionnaire and get a structured automation brief - processes, pain points, volume and tools - reviewed by a Sky specialist.",
  path: "/automate-my-business",
  keywords: ["business automation", "automate my business", "AI back office", "modernise business"],
  kicker: "Automation",
});

export default async function AutomatePage() {
  if (!(await flag("automate_intake", true))) notFound();
  const [questions, sectors, types, s] = await Promise.all([
    query<AutoQuestion>("SELECT id, sector, grp, q_key, label, help, type, options, show_if, sort_order FROM sky_automation_questions WHERE is_active = 1 ORDER BY sort_order, id"),
    listSectors(), listBusinessTypes(), getSession(),
  ]);
  const m = s && s.role !== "admin" ? s : null;
  return (
    <div className="pb-20">
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Automate my business", path: "/automate-my-business" }])} />
      <section className="relative isolate overflow-hidden bg-night text-white">
        <VentureArt motif="ai" label="" className="absolute inset-0 -z-10 size-full opacity-45" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-night via-night/85 to-night/30" />
        <div className="wrap py-12 sm:py-16">
          <p className="eyebrow text-glow">Old business, new engine</p>
          <h1 className="mt-3 max-w-3xl font-display text-[34px] font-extrabold leading-[1.03] tracking-[-0.03em] sm:text-5xl">Automate the business you already <span className="font-serif font-normal italic text-gradient">built.</span></h1>
          <p className="mt-3 max-w-2xl text-[15px] text-white/75">Eight to twelve plain questions about how your days really go. You get a brief with your processes, pain points and a first list of things worth automating - and a specialist who reads it.</p>
        </div>
      </section>
      <div className="wrap mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="rounded-3xl border border-line bg-white p-5 sm:p-8"><AutomateWizard questions={questions} sectors={sectors} types={types} name={m?.name} email={m?.email} /></div>
        <aside className="space-y-3">
          {[[Search, "We read it, not a bot", "Every brief is reviewed by a person at Sky before anyone calls you."], [Gauge, "A score, honestly", "It shows how much room there is to automate and how ready you are. It is a guide, not a verdict."], [Route, "Routed to the right team", "Factory, logistics, back office or retail - the matching specialist picks it up."]].map(([Icon, t, b]) => {
            const I = Icon as typeof Search;
            return <div key={t as string} className="flex gap-3 rounded-2xl bg-mist p-4"><I className="mt-0.5 size-5 shrink-0 text-brand" /><div><p className="font-semibold">{t as string}</p><p className="text-[13.5px] text-muted">{b as string}</p></div></div>;
          })}
        </aside>
      </div>
    </div>
  );
}
