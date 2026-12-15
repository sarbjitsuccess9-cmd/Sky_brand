import Link from "next/link";
import { notFound } from "next/navigation";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader, Panel, StatCard, Table, td, th } from "@/features/admin/components/AdminUI";
import { query } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AD_VIDEOS } from "@/features/seller/ads/queries";
import { getAdvertiser, listLedger, walletSummary } from "@/features/ads/core";
import { campaignsOf, listRefunds, listSlots, listTopups } from "@/features/ads/queries";
import { getAdSettings } from "@/features/ads/settings";
import { ROLE_LABEL, STATUS_LABEL } from "@/features/ads/types";
import { saveCampaignAsStaffAction } from "@/features/ads/actions";
import { CampaignForm } from "@/features/ads/components/CampaignForm";
import { AdjustWalletForm, AdvertiserForm, Disclosure, RecordTopupForm, RefundDecision } from "@/features/ads/components/AdminForms";

export const metadata = { title: "Advertiser · Advertising" };
const inr = (n: number) => `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export default async function AdminAdvertiserPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("ads", "view");
  const { id } = await params;
  const a = await getAdvertiser(Number(id));
  if (!a) notFound();
  const [canEdit, canDelete, camps, ledger, topups, refunds, sum, slots, cats, s] = await Promise.all([
    can("ads", "edit"), can("ads", "delete"), campaignsOf(a.id), listLedger(a.id, 50), listTopups({ advertiser: a.id, limit: 30 }), listRefunds({ advertiser: a.id, limit: 20 }), walletSummary(a.id), listSlots(),
    query<{ id: number; name: string }>("SELECT id, name FROM category_list WHERE status = 1 AND delete_flag = 0 AND eb_vendor_id IS NULL ORDER BY sort_order, name"),
    getAdSettings(),
  ]);
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Advertising" title={a.name} description={`${ROLE_LABEL[a.owner_role] ?? a.owner_role}${a.status === "suspended" ? " · suspended" : ""}${a.trusted ? " · trusted" : ""} · since ${formatDate(a.created_at)}`} actions={<Link href="/admin/ads?tab=advertisers" className="text-[13px] font-semibold text-brand hover:underline">← All advertisers</Link>} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Wallet" value={inr(a.balance)} tone="dark" />
        <StatCard label="Added" value={inr(sum.topups)} tone="ok" />
        <StatCard label="Spent" value={inr(sum.spend)} />
        <StatCard label="Refunded" value={inr(sum.refunds)} tone="warn" />
      </div>
      {canEdit && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Record money received (UPI / bank)"><RecordTopupForm advertiserId={a.id} gst={s.gst_percent} /></Panel>
          <Panel title="Goodwill credit or correction"><AdjustWalletForm advertiserId={a.id} canDebit={canDelete} /></Panel>
        </div>
      )}
      <Panel title="Campaigns" action={canEdit ? <span className="text-[12px] text-muted">Create one below</span> : undefined}>
        <Table head={<><th className={th}>Ad</th><th className={th}>Place</th><th className={th}>Status</th><th className={cn(th, "text-right")}>Views</th><th className={cn(th, "text-right")}>Clicks</th><th className={cn(th, "text-right")}>Spent</th></>}>
          {camps.map((c) => (
            <tr key={c.id} className="border-t border-line/60">
              <td className={td}><Link href={`/admin/ads/campaigns/${c.id}`} className="font-semibold hover:text-brand">{c.name}</Link></td>
              <td className={cn(td, "text-muted")}>{c.slot_label}</td>
              <td className={td}>{STATUS_LABEL[c.status]}</td>
              <td className={cn(td, "text-right tabular-nums")}>{c.impressions.toLocaleString("en-IN")}</td>
              <td className={cn(td, "text-right tabular-nums")}>{c.clicks.toLocaleString("en-IN")}</td>
              <td className={cn(td, "text-right tabular-nums")}>{inr(c.spend)}</td>
            </tr>
          ))}
          {!camps.length && <tr><td colSpan={6} className="py-8 text-center text-muted">No campaigns yet.</td></tr>}
        </Table>
      </Panel>
      {refunds.length > 0 && (
        <Panel title="Refund requests">
          <ul className="divide-y divide-line">
            {refunds.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[13px]"><span>{formatDate(r.requested_at)} · <b>{inr(r.amount)}</b> · {r.reason || "no reason given"}</span>{canEdit && <RefundDecision id={r.id} status={r.status} canApprove={canDelete} />}</li>
            ))}
          </ul>
        </Panel>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Statement">
          <Table head={<><th className={th}>When</th><th className={th}>What</th><th className={cn(th, "text-right")}>Amount</th></>}>
            {ledger.map((l) => (
              <tr key={l.id} className="border-t border-line/60">
                <td className={cn(td, "whitespace-nowrap text-muted")}>{formatDate(l.updated_at)}</td>
                <td className={td}>{l.kind === "spend" ? `Ad spend — campaign #${l.ref_key.split(":")[0]}, ${l.ref_key.split(":")[1] ?? ""}` : l.note || l.kind}</td>
                <td className={cn(td, "text-right font-semibold tabular-nums", l.amount < 0 ? "text-sale" : "text-ok")}>{l.amount < 0 ? "−" : "+"}{inr(Math.abs(l.amount))}</td>
              </tr>
            ))}
            {!ledger.length && <tr><td colSpan={3} className="py-8 text-center text-muted">Nothing yet.</td></tr>}
          </Table>
        </Panel>
        <Panel title="Top-ups">
          <ul className="divide-y divide-line text-[13px]">
            {topups.map((t) => <li key={t.id} className="flex justify-between gap-2 py-2"><span><b className="font-mono text-[12.5px]">{t.receipt_no ?? `#${t.id}`}</b><span className="block text-muted">{formatDate(t.paid_at ?? t.created_at)} · {t.status.replace("_", " ")}</span></span><b className="tabular-nums">{inr(t.amount)}</b></li>)}
            {!topups.length && <li className="py-6 text-center text-muted">No top-ups yet.</li>}
          </ul>
        </Panel>
      </div>
      {canEdit && (
        <>
          <Panel title="Account details"><AdvertiserForm advertiser={a} /></Panel>
          <Disclosure title="Create a campaign for this advertiser">
            <CampaignForm skin="admin" action={saveCampaignAsStaffAction} slots={slots.filter((x) => x.is_active)} videos={AD_VIDEOS} products={[]} categories={cats} canPromoteBrand staff advertiserId={a.id} minBudget={s.min_campaign_budget} minDaily={s.min_daily_budget} next={`/admin/ads?tab=campaigns`} />
          </Disclosure>
        </>
      )}
    </div>
  );
}
