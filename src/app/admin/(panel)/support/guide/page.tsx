import Link from "next/link";
import { Settings2 } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { flag } from "@/features/admin/flags";
import { one, query } from "@/lib/db";
import { GuideFinder, GuideRunner, type ConsoleFull, type ConsoleGuide } from "@/features/ventures/components/Console";
import type { GuideQuestion } from "@/features/ventures/lib";

export const metadata = { title: "Guided support console" };

export default async function GuideConsolePage({ searchParams }: { searchParams: Promise<{ g?: string; q?: string }> }) {
  await requirePermission("support", "view");
  const { g = "", q = "" } = await searchParams;
  const [on, canEdit] = await Promise.all([flag("guide_console", true), can("ventures", "edit")]);
  const guides = on ? await query<ConsoleGuide>("SELECT id, slug, name, category, summary, keywords, venture_slug FROM sky_guides WHERE is_active = 1 AND status = 'published' ORDER BY category, name") : [];
  let full: ConsoleFull | null = null;
  if (on && /^[a-z0-9-]{1,80}$/.test(g)) {
    const row = await one<Omit<ConsoleFull, "questions" | "answers">>("SELECT id, slug, name, category, summary, keywords, venture_slug, version, intro_script, closing_script, enquiry_category, escalate_team, escalation FROM sky_guides WHERE slug = ? AND is_active = 1 AND status = 'published'", [g]);
    if (row) {
      const [questions, answers] = await Promise.all([
        query<GuideQuestion & { id: number }>("SELECT id, q_key, label, say, help, type, options, required, rule_text, show_if FROM sky_guide_questions WHERE guide_id = ? ORDER BY sort_order, id", [row.id]),
        query<{ id: number; kind: string; title: string; body: string; keywords: string | null }>("SELECT id, kind, title, body, keywords FROM sky_guide_answers WHERE guide_id = ? ORDER BY FIELD(kind, 'warning', 'objection', 'faq', 'snippet'), sort_order, id", [row.id]),
      ]);
      full = { ...row, questions, answers };
    }
  }
  return (
    <div className="pb-16 lg:pb-0">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow mb-1 text-brand">Support</p>
          <h1 className="font-display text-2xl font-bold tracking-[-0.02em] text-ink sm:text-[28px]">Guided scripts</h1>
          <p className="mt-0.5 max-w-2xl text-sm text-muted">Pick what the call is about. You get the words to say, the questions to ask, the answers to give - and one button to save it where it belongs. Press <kbd className="rounded bg-mist px-1.5 text-[11px] font-semibold">/</kbd> to search.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/support/desk" className="inline-flex h-9 items-center rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink">Support desk</Link>
          {canEdit && <Link href="/admin/ventures?tab=guides" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Settings2 className="size-4" /> Edit guides</Link>}
        </div>
      </div>
      {!on ? <p className="rounded-2xl border border-line bg-white p-6 text-[14px] text-muted">The guided console is switched off (Feature switches &rarr; guide_console).</p> : (
        <div className="space-y-5">
          <GuideFinder guides={guides} q={q} activeSlug={full?.slug} />
          {full ? <GuideRunner key={full.slug} guide={full} /> : <p className="rounded-2xl border border-dashed border-line bg-white p-8 text-center text-[14px] text-muted">{g ? "That guide is not available." : "Choose a service above to begin."}</p>}
        </div>
      )}
    </div>
  );
}
