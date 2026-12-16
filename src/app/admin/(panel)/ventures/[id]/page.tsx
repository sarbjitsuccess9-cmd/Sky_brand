import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader } from "@/features/admin/components/AdminUI";
import { query } from "@/lib/db";
import { allCategories } from "@/features/ventures/admin-queries";
import { getVentureById, listBusinessTypes, listSectors } from "@/features/ventures/queries";
import { VentureEditor, type EditorText } from "@/features/ventures/components/AdminForms";

export const metadata = { title: "Edit idea" };

export default async function EditVenturePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("ventures", "view");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const v = await getVentureById(id);
  if (!v) notFound();
  const [cats, types, sectors, plans, canEdit, canDelete] = await Promise.all([
    allCategories(), listBusinessTypes(), listSectors(),
    query<{ name: string; best_for: string | null; summary: string | null; includes: string | null; price_min: number | null; price_max: number | null }>("SELECT name, best_for, summary, includes, price_min, price_max FROM sky_venture_plans WHERE venture_id = ? ORDER BY sort_order, id", [id]),
    can("ventures", "edit"), can("ventures", "delete"),
  ]);
  const lakh = (n: number | null) => (n == null ? "" : String(Math.round((n / 100000) * 100) / 100));
  const line = (...p: (string | number | null | undefined)[]) => p.map((x) => String(x ?? "").replace(/[\r\n|]+/g, " ").trim()).join(" | ");
  const text: EditorText = {
    capabilities: v.capabilities.map((c) => line(c.label, c.band)).join("\n"),
    roi: v.roi.map((c) => line(c.title, c.body)).join("\n"),
    faqs: v.faqs.map((c) => line(c.q, c.a)).join("\n"),
    team: v.team.map((c) => line(c.role, c.skills)).join("\n"),
    compliance: v.compliance.join("\n"),
    stages: v.stages.map((s) => line(s.title, s.body, s.role, s.tool, s.automation, s.duration)).join("\n"),
    infra: v.infra.map((s) => line(s.kind, s.name, s.detail, s.qty)).join("\n"),
    plans: plans.map((p) => line(p.name, p.best_for, p.summary, lakh(p.price_min), lakh(p.price_max), (p.includes ?? "").split("\n").map((x) => x.trim()).filter(Boolean).join("; "))).join("\n"),
    media: v.media.map((m) => line(m.kind, m.src, m.poster, m.caption)).join("\n"),
  };
  const opt = (rows: { value: string | number; label: string }[]) => rows;
  return (
    <div>
      <Link href="/admin/ventures" className="mb-3 inline-flex items-center gap-1 text-[13px] font-semibold text-muted hover:text-ink"><ArrowLeft className="size-3.5" /> All ideas</Link>
      <PageHeader title={v.name} eyebrow="Future ventures" description={canEdit ? "Edit the story, the workflow and the plans. Price bands are private: visitors only see them after you approve their request." : "You can look but not change this idea."} />
      {canEdit ? (
        <VentureEditor
          v={{ ...v, status: v.status, motif: v.motif, replaces_slug: v.replaces_slug }}
          text={text}
          categories={opt(cats.map((c) => ({ value: c.id, label: c.name })))}
          types={opt(types.map((t) => ({ value: t.slug, label: t.name })))}
          sectors={opt(sectors.map((s) => ({ value: s.slug, label: s.name })))}
          canDelete={canDelete}
        />
      ) : <pre className="whitespace-pre-wrap rounded-2xl border border-line bg-white p-4 text-[12.5px]">{text.stages}</pre>}
    </div>
  );
}
