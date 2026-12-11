import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { LineSeriesChart } from "@/features/admin/components/Charts";
import { getKeyword, listClusters, listRanks, listStaffOptions, listTargets } from "@/features/keywords/queries";
import { DeleteKeywordForm, KeywordForm, RankDelta, RankForm, RankHistory, StatusPill, TargetForm, TargetList } from "@/features/keywords/components/KeywordForms";
import { posLabel } from "@/features/keywords/types";

export const metadata = { title: "Keyword" };

export default async function KeywordPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("keywords", "view");
  const id = Number((await params).id);
  const k = Number.isInteger(id) && id > 0 ? await getKeyword(id) : null;
  if (!k) notFound();
  const [targets, ranks, clusters, staff, canEdit, canDelete] = await Promise.all([listTargets(id), listRanks(id), listClusters(), listStaffOptions(), can("keywords", "edit"), can("keywords", "delete")]);

  // chart: one line per engine, oldest → newest; position 1 sits at the top of the chart
  const asc = [...ranks].reverse();
  const days = [...new Set(asc.map((r) => String(r.tracked_on).slice(0, 10)))];
  const engines = [...new Set(asc.map((r) => r.engine))];
  const series = engines.map((e) => {
    let last = 0;
    return { name: e, values: days.map((d) => { const r = asc.find((x) => x.engine === e && String(x.tracked_on).slice(0, 10) === d); if (r) last = r.position === 0 ? 101 : r.position; return last ? 101 - last : 0; }) };
  });

  return (
    <div>
      <Link href="/admin/keywords" className="mb-2 inline-flex items-center gap-1 text-[13px] font-medium text-muted hover:text-ink"><ArrowLeft className="size-3.5" /> All keywords</Link>
      <PageHeader title={k.term} description={`${k.intent} intent · priority ${k.priority}${k.cluster_name ? ` · ${k.cluster_name}` : ""}`} actions={<StatusPill s={k.status} />} />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Panel title="Where it ranks">
            <div className="mb-3 flex items-baseline gap-3">
              <span className="font-display text-3xl font-bold tabular-nums">{posLabel(k.last_pos)}</span>
              <RankDelta last={k.last_pos} prev={k.prev_pos} />
              <span className="text-[12.5px] text-muted">{k.last_tracked ? `checked ${String(k.last_tracked).slice(0, 10)}` : "no readings yet"}</span>
            </div>
            {days.length >= 2 ? <LineSeriesChart labels={days.map((d) => d.slice(5))} series={series} format={(v) => (v <= 0 ? "100+" : `#${Math.round(101 - v)}`)} /> : <p className="rounded-xl bg-mist p-4 text-center text-[13px] text-muted">The chart draws itself once there are readings on two different days.</p>}
            {canEdit && <div className="mt-4 border-t border-line pt-4"><RankForm keywordId={k.id} /></div>}
            <div className="mt-4"><RankHistory ranks={ranks.slice(0, 60)} canDelete={canDelete} /></div>
          </Panel>
          <Panel title="Which page should win this search?">
            <TargetList targets={targets} canEdit={canEdit} />
            {canEdit && <div className="mt-3 border-t border-line pt-3"><TargetForm keywordId={k.id} /></div>}
          </Panel>
        </div>
        <div className="space-y-4">
          <Panel title="Details">
            {canEdit ? <div className="[&>form]:grid-cols-1 sm:[&>form]:grid-cols-2 lg:[&>form]:grid-cols-1"><KeywordForm k={k} clusters={clusters.map((c) => ({ id: c.id, name: c.name }))} staff={staff} /></div> : <p className="text-[13px] text-muted">{k.notes ?? "No notes."}</p>}
          </Panel>
          {canDelete && <DeleteKeywordForm id={k.id} />}
        </div>
      </div>
    </div>
  );
}
