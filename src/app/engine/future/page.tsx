import Link from "next/link";
import { notFound } from "next/navigation";
import { Bot } from "lucide-react";
import { flag } from "@/features/admin/flags";
import { getEngine } from "@/features/engine/shared/context";
import { listPublished, myPickSlugs } from "@/features/ventures/queries";
import { HonestNote, VentureCard } from "@/features/ventures/components/Cards";

export const metadata = { title: "Future ventures" };

export default async function EngineFuturePage() {
  if (!(await flag("ventures_public", true))) notFound();
  await getEngine();
  const [all, picks] = await Promise.all([listPublished(), myPickSlugs()]);
  return (
    <div className="space-y-5">
      <header>
        <p className="eyebrow text-brand">Look ahead</p>
        <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">Future ventures</h1>
        <p className="mt-1 max-w-2xl text-[14px] text-muted">Concepts and roadmap ideas for where business is heading. Heart the ones you like and ask for details; prices appear after a Sky specialist approves your request.</p>
      </header>
      <HonestNote />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {all.map((v) => <VentureCard key={v.id} v={v} picked={picks.includes(v.slug)} />)}
      </div>
      <Link href="/automate-my-business" className="flex items-center gap-3 rounded-2xl border border-line bg-white p-4 text-[14px] font-semibold hover:border-ink"><Bot className="size-5 text-brand" /> Want your existing business automated? Tell us how it runs today.</Link>
      {picks.length > 0 && <Link href="/future/mine" className="inline-block text-[13px] font-semibold text-brand">See my {picks.length} picked ideas</Link>}
    </div>
  );
}
