import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { adminTour, adminTours, tourDto, tourStats } from "@/features/tutorials/queries";
import { DeleteTour, DuplicateButton, StatusButton, StepForm, TourMetaForm, TourPreview } from "@/features/tutorials/components/AdminForms";
import { PANELS } from "@/features/tutorials/types";

export const metadata = { title: "Edit tutorial" };

export default async function EditTutorialPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("tutorials", "view");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [canEdit, canDelete] = await Promise.all([can("tutorials", "edit"), can("tutorials", "delete")]);
  const others = (await adminTours({})).map((t) => ({ slug: t.slug, title: t.title }));

  if (id === "new") {
    if (!canEdit) notFound();
    return (
      <div className="max-w-3xl">
        <Back />
        <PageHeader eyebrow="Tutorials" title="New tutorial" description="Start with the basics. You add the steps on the next screen." />
        <Panel><TourMetaForm allTours={others} canEdit /></Panel>
      </div>
    );
  }
  const data = Number(id) > 0 ? await adminTour(Number(id)) : null;
  if (!data) notFound();
  const { tour, steps } = data;
  const [stat] = await tourStats(30, tour.id);
  const dto = tourDto(tour, steps, steps.length, null);
  const base = tour.route && !tour.route.includes("*") ? tour.route : tour.route.endsWith("/*") && !tour.route.slice(0, -2).includes("*") ? tour.route.slice(0, -2) : (PANELS.find((p) => p.key === tour.panel)?.prefix ?? "/");
  const live = `${base}${base.includes("?") ? "&" : "?"}tour=${tour.slug}${tour.panel === "admin" ? "&preview=1" : ""}`;
  const maxReach = Math.max(1, ...(stat?.reach ?? [0]));
  return (
    <div>
      <Back />
      <PageHeader
        eyebrow={`Tutorials · ${tour.kind === "tip" ? "tip" : "guided tour"}`}
        title={tour.title}
        description={`/help/tutorials/${tour.slug} · ${steps.length} step${steps.length === 1 ? "" : "s"}`}
        actions={
          <>
            {tour.status === "published" ? <Badge tone="ok">Published</Badge> : <Badge tone="muted">Draft</Badge>}
            <StatusButton id={tour.id} published={tour.status === "published"} canEdit={canEdit} />
            {tour.status === "published" && <Link href={`/help/tutorials/${tour.slug}`} target="_blank" className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line px-3 text-[12px] font-semibold hover:border-ink"><ExternalLink className="size-3.5" /> Public page</Link>}
            {canEdit && <DuplicateButton id={tour.id} />}
          </>
        }
      />
      {sp.created && <p className="mb-4 rounded-2xl border border-ok/30 bg-ok/10 px-4 py-3 text-[13px] font-medium">Saved as a draft. Add the steps below, check the preview, then publish.</p>}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-5">
          <Panel title="Details"><TourMetaForm tour={tour} allTours={others} canEdit={canEdit} /></Panel>
          <Panel title={`Steps (${steps.length})`} action={<Link href={live} target="_blank" className="text-[12px] font-semibold text-brand hover:underline">Try it live ↗</Link>}>
            <div className="space-y-2.5">
              {steps.map((s, i) => <StepForm key={s.id} tourId={tour.id} step={s} index={i} count={steps.length} canEdit={canEdit} canDelete={canDelete} />)}
              {steps.length === 0 && <p className="rounded-2xl border border-dashed border-line p-5 text-center text-[13px] text-muted">{tour.kind === "tip" ? "A tip needs one card: add the text below." : "No steps yet. Add the first one below."}</p>}
            </div>
            {canEdit && (
              <details className="mt-4 rounded-2xl border border-brand/30 bg-brand-50/40" open={steps.length === 0}>
                <summary className="cursor-pointer list-none px-4 py-3 text-[13.5px] font-semibold text-brand marker:hidden">+ Add a step</summary>
                <div className="border-t border-brand/20 p-4"><StepForm tourId={tour.id} canEdit canDelete={false} /></div>
              </details>
            )}
            <p className="mt-3 text-[12px] text-muted">&ldquo;Try it live&rdquo; opens the real page with this tour running. It works as you only when you are signed in to that panel; staff can always preview admin tours.</p>
          </Panel>
          {canDelete && <div className="flex justify-end"><DeleteTour id={tour.id} /></div>}
        </div>
        <div className="min-w-0 space-y-5 xl:sticky xl:top-20">
          <Panel title="Preview"><TourPreview tour={dto} /></Panel>
          <Panel title="Last 30 days">
            {stat ? (
              <div className="space-y-3 text-[13px]">
                <div className="grid grid-cols-3 gap-2 text-center">
                  {[["Views", stat.views], ["Started", stat.starts], ["Finished", stat.completes]].map(([l, v]) => <div key={String(l)} className="rounded-xl bg-mist/60 p-2"><p className="font-display text-xl font-bold tabular-nums">{v}</p><p className="text-[11px] text-muted">{l}</p></div>)}
                </div>
                <p className="text-muted">Skipped {stat.skips} · paused {stat.exits} · helpful {stat.helpful} yes / {stat.unhelpful} no</p>
                {stat.dropStep != null && <p className="rounded-xl bg-gold/15 px-3 py-2 font-medium">Most people stop at step {stat.dropStep + 1}{stat.dropTitle ? `: ${stat.dropTitle}` : ""} ({stat.dropCount}).</p>}
                {stat.reach.some((n) => n > 0) && (
                  <div>
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-faint">People reaching each step</p>
                    <ul className="space-y-1">
                      {stat.reach.map((n, i) => (
                        <li key={i} className="flex items-center gap-2 text-[12px]"><span className="w-12 shrink-0 text-muted">Step {i + 1}</span><span className="h-2 flex-1 overflow-hidden rounded-full bg-mist"><span className="block h-full rounded-full bg-brand" style={{ width: `${(n / maxReach) * 100}%` }} /></span><span className="w-8 text-right tabular-nums">{n}</span></li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : null}
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Back() {
  return <Link href="/admin/tutorials" className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted hover:text-ink"><ArrowLeft className="size-4" /> All tutorials</Link>;
}
