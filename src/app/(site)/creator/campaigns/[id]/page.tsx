import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Copy, MousePointerClick } from "lucide-react";
import { formatINR } from "@/lib/format";
import { requireRole } from "@/lib/session";
import { CREATOR_ROLES, STATUS, type EngagementStatus } from "@/features/influencers/config";
import { creatorEngagement, deliverables, disputesFor, engagementStats, myCreator, timeline } from "@/features/influencers/queries";
import { StatusPill } from "@/features/influencers/components/Bits";
import { BriefSummary, DeliverableList, Timeline } from "@/features/influencers/components/Detail";
import { DeliverableForm, DisputeForm, RespondPanel } from "@/features/influencers/components/CreatorForms";

export default async function CreatorCampaign({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireRole(CREATOR_ROLES, "/creator");
  const c = (await myCreator(s.role, s.uid))!;
  const e = await creatorEngagement(Number((await params).id), c.id);
  if (!e) notFound();
  const [items, events, stats, disputes] = await Promise.all([deliverables(e.id), timeline(e.id), engagementStats(e.id), disputesFor(e.id)]);
  const st = STATUS[e.status as EngagementStatus];
  const tracked = e.pay_model !== "fixed" && !!e.product_link && !["declined", "cancelled", "invited", "quoted"].includes(e.status);
  const fee = e.agreed_amount ? Math.round(e.agreed_amount * e.fee_percent) / 100 : 0;
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <div className="space-y-6">
        <Link href="/creator" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted hover:text-ink"><ArrowLeft className="size-4" /> All campaigns</Link>
        <header className="rounded-3xl border border-line bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><p className="text-[12.5px] font-semibold uppercase tracking-wider text-muted">{e.brand_name}</p><h2 className="font-display text-[24px] font-extrabold leading-tight tracking-tight">{e.title}</h2></div>
            <StatusPill status={e.status} />
          </div>
          <p className="mt-2 text-[14px] text-muted">{st.creator}</p>
          <div className="mt-5"><BriefSummary b={e} offer={e.offer_amount} /></div>
        </header>

        {["invited", "quoted"].includes(e.status) && (
          <section className="rounded-3xl border border-brand/25 bg-brand/5 p-5 sm:p-6">
            <h3 className="mb-1 font-display text-[18px] font-bold">{e.status === "quoted" ? "Your quote is with the brand" : "Reply to this brief"}</h3>
            {e.status === "quoted" && <p className="mb-3 text-[13.5px] text-muted">You quoted {formatINR(e.quote_amount)}. You can change it until the brand accepts.</p>}
            <RespondPanel id={e.id} offer={e.offer_amount} quoted={e.status === "quoted"} />
          </section>
        )}

        {["accepted", "revision", "in_review", "approved", "completed"].includes(e.status) && (
          <section className="space-y-3">
            <h3 className="font-display text-[18px] font-bold">Your deliverables</h3>
            <DeliverableList items={items} />
            {["accepted", "revision"].includes(e.status) && (
              <>
                {!e.funded && e.agreed_amount ? <p className="rounded-xl bg-warn/10 px-4 py-2.5 text-[13px]">The brand hasn&apos;t put the money into Sky&apos;s hold yet. You can start, but we suggest waiting until it shows as funded.</p> : null}
                <DeliverableForm id={e.id} channels={c.channels.map((x) => x.platform)} revision={e.status === "revision"} />
              </>
            )}
          </section>
        )}
      </div>

      <aside className="space-y-6">
        {e.agreed_amount != null && (
          <div className="rounded-3xl border border-line bg-white p-5">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-muted">Your earnings</p>
            <p className="font-display text-[30px] font-extrabold tabular-nums">{formatINR((e.agreed_amount ?? 0) - fee)}</p>
            <p className="text-[12.5px] text-muted">{formatINR(e.agreed_amount)} agreed − Sky fee {e.fee_percent}% ({formatINR(fee)})</p>
            <p className="mt-2 text-[12.5px]"><b>{e.funded ? "Brand has funded this campaign" : e.agreed_amount ? "Waiting for the brand to fund" : "Performance pay"}</b></p>
          </div>
        )}
        {tracked && (
          <div className="rounded-3xl border border-line bg-white p-5">
            <p className="flex items-center gap-1.5 font-display text-[16px] font-bold"><MousePointerClick className="size-4 text-brand" /> Your tracking link</p>
            <p className="mt-1 text-[12.5px] text-muted">Put this in your bio or caption — we count clicks, and the brand records sales or leads from it.</p>
            <p className="mt-2 flex items-center gap-2 break-all rounded-xl bg-mist px-3 py-2 font-mono text-[12px]"><Copy className="size-3.5 shrink-0" />/influencers/go/{e.track_code}</p>
            <dl className="mt-3 grid grid-cols-4 gap-2 text-center">
              {[["Clicks", stats.clicks], ["Sales", stats.sales], ["Leads", stats.leads], ["Sales ₹", stats.value]].map(([k, v]) => <div key={k as string} className="rounded-xl bg-mist py-2"><dd className="font-display text-[16px] font-bold tabular-nums">{Number(v).toLocaleString("en-IN")}</dd><dt className="text-[10.5px] text-muted">{k}</dt></div>)}
            </dl>
          </div>
        )}
        <div className="rounded-3xl border border-line bg-white p-5">
          <h3 className="mb-3 font-display text-[16px] font-bold">Timeline</h3>
          <Timeline events={events} />
        </div>
        {disputes.map((d) => (
          <div key={d.id} className="rounded-2xl border border-sale/25 bg-sale/5 p-4 text-[13px]"><b>Dispute {d.status}</b> · raised by {d.raised_by}<p className="mt-1">{d.reason}</p>{d.resolution && <p className="mt-1 text-muted">Sky: {d.resolution}</p>}</div>
        ))}
        {!["invited", "quoted", "declined", "cancelled", "completed"].includes(e.status) && !disputes.some((d) => d.status === "open") && <DisputeForm id={e.id} />}
      </aside>
    </div>
  );
}
