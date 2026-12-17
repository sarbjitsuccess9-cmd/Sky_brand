import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { DatesEditor, DeleteOccasionButton, OccasionForm } from "@/features/occasions/components/AdminForms";
import { getById } from "@/features/occasions/queries";
import { motifOptions } from "@/features/occasions/art/motifs";

export const metadata = { title: "Edit occasion" };

export default async function EditOccasion({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("occasions", "view");
  const { id } = await params;
  const canEdit = await can("occasions", "edit");
  const motifs = motifOptions;
  if (id === "new") {
    return (
      <div>
        <PageHeader eyebrow="Occasions" title="Add an occasion" description="Pick a logo style, write the banner, then add the date(s)." />
        {canEdit ? <OccasionForm motifs={motifs} /> : <p className="text-sm text-muted">You do not have permission to add occasions.</p>}
      </div>
    );
  }
  const n = Number(id);
  const got = Number.isInteger(n) && n > 0 ? await getById(n) : null;
  if (!got) notFound();
  const { occ, dates } = got;
  return (
    <div>
      <PageHeader
        eyebrow="Occasions"
        title={occ.name}
        description={occ.is_seed ? "Ships with Sky. You can change anything or switch it off." : "Added by your team."}
        actions={
          <>
            <Link href={`/admin/occasions`} className="inline-flex h-10 items-center rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink">All occasions</Link>
            <a href={`/?occasion=${occ.slug}`} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-full bg-ink px-4 text-[13px] font-semibold text-white hover:bg-night-3">Preview on the site <ExternalLink className="size-3.5" /></a>
          </>
        }
      />
      {canEdit ? <OccasionForm occ={occ} motifs={motifs} /> : <p className="text-sm text-muted">You can view this occasion but not change it.</p>}
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Panel title="Dates">
          {canEdit ? <DatesEditor occasionId={occ.id} dates={dates} /> : <ul className="text-[13px]">{dates.map((d) => <li key={d.id}>{d.starts_on} to {d.ends_on}</li>)}</ul>}
          <p className="mt-3 text-[12px] text-muted">Moon-based dates here are estimates for Delhi (about one day either way elsewhere). Check against a local calendar and edit.</p>
        </Panel>
        {canEdit && <Panel title="Delete"><DeleteOccasionButton id={occ.id} seed={occ.is_seed === 1} /></Panel>}
      </div>
    </div>
  );
}
