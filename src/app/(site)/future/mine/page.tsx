import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowRight, BadgeCheck, Heart } from "lucide-react";
import { flag } from "@/features/admin/flags";
import { getSession } from "@/lib/session";
import { buildMetadata } from "@/features/seo/metadata";
import { ButtonLink } from "@/components/ui/Button";
import { approvedVentureIds, listPublished, myPickSlugs, related } from "@/features/ventures/queries";
import { HonestNote, StatusBadge, VentureCard } from "@/features/ventures/components/Cards";
import { VentureArt } from "@/features/ventures/components/art";
import { RequestForm } from "@/features/ventures/components/Public";

export const metadata = buildMetadata({ title: "My futures", description: "The future business ideas you chose, with related ideas and a way to ask for details.", path: "/future/mine", noindex: true });

export default async function MyFuturesPage() {
  if (!(await flag("ventures_public", true))) notFound();
  const slugs = await myPickSlugs();
  if (!slugs.length) redirect("/future#choose");
  const [mine, approved, session, requestsOn] = await Promise.all([listPublished({ slugs }), approvedVentureIds(), getSession(), flag("ventures_requests", true)]);
  // related = same category or sector as anything chosen, minus what is already chosen
  const rel = new Map<number, Awaited<ReturnType<typeof related>>[number]>();
  for (const v of mine) for (const r of await related(v, 3)) if (!slugs.includes(r.slug)) rel.set(r.id, r);
  const member = session && session.role !== "admin" ? session : null;
  return (
    <div className="pb-20">
      <section className="relative isolate overflow-hidden bg-night text-white">
        <VentureArt motif={mine[0]?.motif} label="" className="absolute inset-0 -z-10 size-full opacity-40" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-night via-night/85 to-night/30" />
        <div className="wrap py-12 sm:py-16">
          <p className="eyebrow text-glow">Made for you</p>
          <h1 className="mt-3 max-w-3xl font-display text-[34px] font-extrabold leading-[1.03] tracking-[-0.03em] sm:text-5xl">
            Your futures, <span className="font-serif font-normal italic text-gradient">{mine.length === 1 ? "one idea" : `${mine.length} ideas`}.</span>
          </h1>
          <p className="mt-3 max-w-2xl text-[15px] text-white/75">Only what you chose, with a few close neighbours. Change your picks any time with the heart on a card.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            {requestsOn && <ButtonLink href="#request" variant="light" size="lg" arrow>Request details &amp; pricing</ButtonLink>}
            <ButtonLink href="/future#choose" variant="glass" size="lg">Change my picks</ButtonLink>
          </div>
        </div>
      </section>
      <div className="wrap mt-8 space-y-12">
        <HonestNote />
        <section aria-label="Your picks">
          <div className="grid gap-5 lg:grid-cols-2">
            {mine.map((v) => (
              <div key={v.id} className="space-y-2">
                <VentureCard v={v} picked />
                <p className="flex items-center gap-2 px-1 text-[13px] text-muted">{approved.has(v.id) ? <><BadgeCheck className="size-4 text-ok" /> Plan prices unlocked for you on this idea.</> : <><StatusBadge status={v.status} /> Price on request.</>}</p>
              </div>
            ))}
          </div>
        </section>
        {rel.size > 0 && (
          <section>
            <h2 className="flex items-center gap-2 font-display text-2xl font-bold tracking-tight"><Heart className="size-5 text-brand" /> Close to what you chose</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[...rel.values()].slice(0, 3).map((r) => <VentureCard key={r.id} v={r} picked={false} />)}</div>
          </section>
        )}
        {requestsOn && (
          <section id="request" className="scroll-mt-24 rounded-3xl bg-mist p-5 sm:p-8">
            <p className="eyebrow text-brand">Next step</p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">Build these with Sky</h2>
            <p className="mb-5 mt-1.5 max-w-2xl text-[14.5px] text-muted">One request covers every idea you tick. A specialist is assigned and plan prices unlock once our team approves.</p>
            <div className="rounded-3xl border border-line bg-white p-5 sm:p-7"><RequestForm items={mine.map((v) => ({ slug: v.slug, name: v.name }))} name={member?.name} email={member?.email} /></div>
          </section>
        )}
        <Link href="/automate-my-business" className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-brand">Already running a business? Automate it <ArrowRight className="size-4" /></Link>
      </div>
    </div>
  );
}
