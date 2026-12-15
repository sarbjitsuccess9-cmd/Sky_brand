import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, Lock } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { Panel, Pager } from "@/features/admin/components/AdminUI";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { audienceFacets, lastAudience, listAudiences } from "@/features/leadgen/admin/audience";
import { parseFilter } from "@/features/leadgen/admin/core";
import { batchDetail, batchLeads, batchOffers, deliveryLog } from "@/features/leadgen/admin/queries";
import { AddLeadsPanel, BatchControls, RetargetPanel, SaveSetForm, WithdrawButton } from "@/features/leadgen/admin/components/BatchTools";
import { ASSIGN_MODES, BATCH_STATUS_TONE, budgetLabel, CONTACT_POLICIES, humanize, OFFER_STATE_TONE, ROLE_LABEL } from "@/features/leadgen/admin/types";
import { timeAgo } from "@/lib/format";

export const metadata = { title: "Lead batch" };
type SP = Record<string, string | undefined>;

export default async function BatchPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  await requirePermission("leads", "view");
  const id = Number((await params).id);
  const sp = await searchParams;
  const b = Number.isFinite(id) ? await batchDetail(id) : null;
  if (!b) notFound();
  const [canEdit, canExport, canDelete] = await Promise.all([can("leads", "edit"), can("leads", "export"), can("leads", "delete")]);
  const page = Math.max(1, Number(sp.page) || 1);
  const [leads, offers, recent, facets, last, saved] = await Promise.all([
    batchLeads(id), batchOffers(id, { state: sp.state }, page), deliveryLog({ batch: id }, 1, 12),
    canEdit ? audienceFacets() : null, canEdit ? lastAudience() : null, canEdit ? listAudiences("saved", 50) : [],
  ]);
  const filter = parseFilter(b.filter_json);
  const opt = (a: { id: number; name: string; member_count: number; created_at: string; batch_title: string | null }) => ({ id: a.id, name: a.name, member_count: a.member_count, created_at: a.created_at, batch_title: a.batch_title });
  const stats: [string, number][] = [["Leads", b.lead_count], ["Still open", b.open_count], ["Offers sent", b.offer_count], ["Claimed", b.claimed_count], ["Won", b.converted_count]];
  const cats = facets?.categories.map((c) => c.key) ?? [];
  const filterBits = [filter.roles.map((r) => ROLE_LABEL[r]).join(", "), filter.plans.map(humanize).join(", "), filter.categories.map(humanize).join(", "), filter.types.map(humanize).join(", "), filter.states.join(", "), filter.cities.join(", "), filter.picked.length ? `${filter.picked.length} hand-picked` : ""].filter(Boolean);
  return (
    <div>
      <Link href="/admin/leadgen" className="mb-2 inline-flex items-center gap-1 text-[13px] font-medium text-muted hover:text-ink"><ArrowLeft className="size-4" /> Lead batches</Link>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><h1 className="font-display text-2xl font-bold tracking-tight sm:text-[28px]">{b.title}</h1><Badge tone={BATCH_STATUS_TONE[b.status] ?? "muted"} className="capitalize">{b.status}</Badge></div>
          <p className="mt-0.5 text-[13px] text-muted"><span className="font-mono">{b.code}</span> · {ASSIGN_MODES[b.assign_mode].label}{b.assign_mode === "claim" && b.max_claims > 1 ? ` (up to ${b.max_claims} members per lead)` : ""} · created {timeAgo(b.created_at)}{b.creator ? ` by ${b.creator}` : ""}{b.status === "scheduled" && b.send_at ? ` · goes out ${b.send_at.slice(0, 16)}` : ""}</p>
        </div>
        {canExport && <Link href={`/admin/leadgen/export?kind=leads&batch=${id}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Download className="size-3.5" /> Leads CSV</Link>}
      </div>
      {sp.notice && <p className="mb-3 rounded-xl bg-warn/10 p-3 text-[13px] text-warn">Saved as a draft: {sp.notice}</p>}

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map(([k, v]) => <div key={k} className="rounded-2xl border border-line bg-white p-3"><p className="text-[12px] text-muted">{k}</p><p className="font-display text-2xl font-bold tabular-nums">{v}</p></div>)}
      </div>

      <div className="mb-5 space-y-3">
        <BatchControls id={id} status={b.status} sendAt={b.send_at} canEdit={canEdit} canDelete={canDelete} hasOffers={b.offer_count > 0} />
        {canEdit && !["done", "cancelled"].includes(b.status) && (
          <div className="flex flex-wrap items-start gap-2">
            <AddLeadsPanel id={id} categories={cats} fixed={b.assign_mode === "fixed"} />
            {facets && <RetargetPanel id={id} facets={facets} lastSet={last ? opt(last) : null} saved={saved.map(opt)} current={{ mode: b.audience_mode, filter, audienceId: b.audience_id }} />}
          </div>
        )}
      </div>

      <div className="mb-5 grid gap-4 lg:grid-cols-3">
        <Panel title="Audience" className="lg:col-span-2">
          <p className="text-[13.5px]"><b>{b.members || "—"}</b> member{b.members === 1 ? "" : "s"} · {b.audience_mode === "last" ? "reused the last user set" : b.audience_mode === "saved" ? "a saved set" : b.audience_mode === "picked" ? "hand-picked" : "matched by filters"}{b.audience_name ? ` — ${b.audience_name}` : ""}</p>
          <p className="mt-1 text-[12.5px] text-muted">{filterBits.length ? filterBits.join(" · ") : "Everyone active (no filters)"}</p>
          <p className="mt-1 text-[12.5px] text-muted">Expires {b.expiry_hours}h after sending{b.assign_mode !== "claim" ? ` · ${b.accept_hours}h to accept` : ""}{b.respect_caps ? " · daily limits on" : " · daily limits off"}{b.match_category ? " · category match" : ""}{b.match_city ? " · city match" : ""}{b.track_crm ? " · mirrored to CRM" : ""}</p>
          {canEdit && b.audience_id && <div className="mt-3"><SaveSetForm audienceId={b.audience_id} /></div>}
        </Panel>
        <Panel title="Privacy">
          <p className="flex items-start gap-2 text-[13px]"><Lock className="mt-0.5 size-4 shrink-0 text-brand" /><span><b>{CONTACT_POLICIES[b.contact_policy].label}.</b> {CONTACT_POLICIES[b.contact_policy].hint}</span></p>
        </Panel>
      </div>

      <Panel title={`Leads (${leads.length})`} bodyClass="p-0" className="mb-5">
        {leads.length === 0 ? <div className="p-4"><EmptyState icon={<Lock className="size-5" />} title="No leads in this batch" body="Add some above." /></div> : (
          <ul className="divide-y divide-line">
            {leads.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-[13px]">
                <div className="min-w-0 flex-1 basis-64">
                  <p className="font-semibold">{l.full_name} <span className="font-mono text-[11px] font-normal text-muted">{l.code}</span></p>
                  <p className="truncate text-[12px] text-muted">{[l.phone, l.email].filter(Boolean).join(" · ")} · {l.need_text || humanize(l.category)}{l.city ? ` · ${l.city}` : ""}{l.budget ? ` · ${budgetLabel(l.budget)}` : ""}</p>
                  {l.claimers && <p className="text-[12px] font-medium text-ok">Claimed by {l.claimers}</p>}
                </div>
                <Badge tone={l.status === "open" ? "brand" : l.status === "full" ? "ok" : "muted"} className="capitalize">{l.status === "full" ? "taken" : l.status}</Badge>
                <span className="text-[12px] text-muted">{l.claims_count}/{l.max_claims} claimed · {l.offer_count} offered · {l.waiting} waiting</span>
                {l.expires_at && l.status === "open" && <span className="text-[12px] text-faint">expires {l.expires_at.slice(0, 16)}</span>}
                {canEdit && l.status === "open" && <WithdrawButton leadId={l.id} />}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title={`Who got it (${offers.total})`} bodyClass="p-0" className="mb-5" action={
        <div className="no-scrollbar flex max-w-full gap-1 overflow-x-auto text-[12px]">{["", "offered", "claimed", "declined", "expired", "withdrawn"].map((s) => <Link key={s} href={`/admin/leadgen/${id}${s ? `?state=${s}` : ""}`} className={`rounded-full px-2.5 py-1 font-semibold ${(sp.state ?? "") === s ? "bg-ink text-white" : "text-muted hover:text-ink"}`}>{s ? humanize(s) : "All"}</Link>)}</div>
      }>
        {offers.rows.length === 0 ? <p className="p-4 text-[13px] text-muted">No offers yet. They appear when you send.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-[13px]">
              <thead><tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-faint"><th className="px-4 py-2">Member</th><th className="px-3 py-2">Lead</th><th className="px-3 py-2">State</th><th className="px-3 py-2">Their pipeline</th><th className="px-3 py-2">Offered</th></tr></thead>
              <tbody>
                {offers.rows.map((o) => (
                  <tr key={o.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-2"><b>{o.member_name ?? `#${o.member_id}`}</b> <span className="text-[11px] text-muted">{ROLE_LABEL[o.member_role as keyof typeof ROLE_LABEL]} · {humanize(o.plan_key)}</span></td>
                    <td className="px-3 py-2">{o.lead_name} <span className="font-mono text-[11px] text-muted">{o.lead_code}</span></td>
                    <td className="px-3 py-2"><Badge tone={OFFER_STATE_TONE[o.state] ?? "muted"} className="capitalize">{o.state}</Badge>{o.kind === "assigned" && <span className="ml-1 text-[11px] text-muted">assigned</span>}{o.decline_reason ? <span className="ml-1 text-[11px] text-muted">“{o.decline_reason}”</span> : null}{o.intro_requested_at ? <span className="ml-1 text-[11px] font-semibold text-warn">intro asked</span> : null}</td>
                    <td className="px-3 py-2 capitalize">{o.member_status ?? "—"}{o.converted_at ? " ✓" : ""}</td>
                    <td className="px-3 py-2 text-[12px] text-muted">{o.offered_at.slice(0, 16)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="px-4 pb-3"><Pager page={page} total={offers.total} pageSize={25} basePath={`/admin/leadgen/${id}`} params={{ state: sp.state }} /></div>
      </Panel>

      <Panel title="Delivery log" action={<Link href={`/admin/leadgen?tab=log&batch=${id}`} className="text-[12px] font-semibold text-brand">Everything →</Link>}>
        {recent.rows.length === 0 ? <p className="text-[13px] text-muted">Nothing yet.</p> : (
          <ul className="divide-y divide-line text-[13px]">
            {recent.rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 py-1.5"><Badge tone="muted" className="capitalize">{humanize(r.event)}</Badge><span className="min-w-0 flex-1 truncate">{r.member_name ? <b>{r.member_name} </b> : null}<span className="text-muted">{r.detail}</span></span><span className="text-[12px] text-faint">{r.created_at.slice(5, 16)}</span></li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
