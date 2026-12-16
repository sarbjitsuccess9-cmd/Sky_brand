import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { buildMetadata } from "@/features/seo/metadata";
import { getBriefByToken } from "@/features/ventures/queries";
import { GROUP_LABEL, TIER_LABEL, parseJson } from "@/features/ventures/lib";
import { HonestNote } from "@/features/ventures/components/Cards";

export const metadata = buildMetadata({ title: "Your automation brief", description: "Your structured automation brief.", path: "/automate-my-business", noindex: true });

type Brief = { byGroup: Record<string, { label: string; value: string }[]>; suggestions: { slug: string; name: string }[]; score: number; tier: string };

export default async function BriefPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const b = await getBriefByToken(token);
  if (!b) notFound();
  const brief = parseJson<Brief>(b.brief, { byGroup: {}, suggestions: [], score: b.score, tier: b.tier });
  return (
    <div className="wrap py-10 sm:py-14">
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <p className="eyebrow text-brand">Brief {b.code}</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">Your automation brief for {b.business_name}</h1>
          <p className="mt-2 text-[14.5px] text-muted">Thank you, {b.contact_name.split(" ")[0]}. A specialist{b.team_label ? ` from our ${b.team_label}` : ""} will read this and message you. Status: <b>{b.status}</b>.</p>
        </div>
        <div className="rounded-3xl bg-night p-6 text-white">
          <p className="eyebrow text-glow">First reading</p>
          <p className="mt-1 font-display text-3xl font-extrabold">{TIER_LABEL[brief.tier] ?? brief.tier} <span className="text-white/50">· {brief.score}/100</span></p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-glow" style={{ width: `${Math.min(100, brief.score)}%` }} /></div>
          <p className="mt-3 text-[13.5px] text-white/70">The score shows how much repeat work you described and how ready your set-up is. It is a conversation starter, not a verdict.</p>
        </div>
        {brief.suggestions.length > 0 && (
          <section>
            <h2 className="font-display text-xl font-bold tracking-tight">Where we would look first</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">{brief.suggestions.map((s) => <Link key={s.slug} href={`/future/${s.slug}`} className="group flex items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4 font-semibold hover:border-ink">{s.name}<ArrowRight className="size-4 transition-transform group-hover:translate-x-1" /></Link>)}</div>
          </section>
        )}
        {Object.entries(brief.byGroup).map(([g, rows]) => (
          <section key={g} className="rounded-3xl border border-line bg-white p-5">
            <h2 className="font-display text-lg font-bold tracking-tight">{GROUP_LABEL[g] ?? g}</h2>
            <dl className="mt-2 divide-y divide-line">{rows.map((r) => <div key={r.label} className="py-2.5 text-[14px]"><dt className="text-muted">{r.label}</dt><dd className="mt-0.5 font-medium">{r.value}</dd></div>)}</dl>
          </section>
        ))}
        <HonestNote />
      </div>
    </div>
  );
}
