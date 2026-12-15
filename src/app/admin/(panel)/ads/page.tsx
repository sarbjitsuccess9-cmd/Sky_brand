import Link from "next/link";
import { BadgeCheck, Download, Eye, IndianRupee, Megaphone, MousePointerClick, ShieldAlert, Wallet } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { LinkTabs, PageHeader, Pager, Panel, StatCard, Table, td, th, filterInput } from "@/features/admin/components/AdminUI";
import { AutoSubmitSelect } from "@/features/admin/components/ActionForm";
import { AreaBarChart, HBarList } from "@/features/admin/components/Charts";
import { flag } from "@/features/admin/flags";
import { query } from "@/lib/db";
import { formatCompact, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  adsOverview, campaignReport, listAdvertisers, listCampaigns, listEnquiries, listFlags, listRefunds, listSellerCampaigns, listSlots, listTopups, series, spendBySlot, topAdvertisers, todayStr,
} from "@/features/ads/queries";
import { AD_SETTING_HELP, getAdSettings } from "@/features/ads/settings";
import { purgeAdLogs } from "@/features/ads/serve";
import { ctr, fmtRate, CAMPAIGN_STATUSES, ROLE_LABEL, STATUS_LABEL, type CampaignRow } from "@/features/ads/types";
import { AdCard } from "@/features/ads/components/AdCard";
import {
  AdvertiserForm, BulkCampaigns, EnquiryActions, FlagActions, RefundDecision, ReviewPanel, RowCheck, ScanButton, SellerCampaignControls, SettingsForm, SlotEditor, SwitchToggle, Disclosure,
} from "@/features/ads/components/AdminForms";

export const metadata = { title: "Advertising" };

const inr = (n: number) => `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const TONE: Record<string, string> = { draft: "bg-mist text-muted", pending: "bg-warn/10 text-warn", approved: "bg-ok/10 text-ok", paused: "bg-warn/10 text-warn", rejected: "bg-sale/10 text-sale", ended: "bg-mist text-faint" };
const Chip = ({ s }: { s: string }) => <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold", TONE[s] ?? "bg-mist text-muted")}>{STATUS_LABEL[s as keyof typeof STATUS_LABEL] ?? s}</span>;

export default async function AdsAdminPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("ads", "view");
  const sp = await searchParams;
  const [canEdit, canDelete, canExport] = await Promise.all([can("ads", "edit"), can("ads", "delete"), can("ads", "export")]);
  const ov = await adsOverview();
  const TABS = [
    { key: "overview", label: "Overview" },
    { key: "review", label: "Review queue", count: ov.pending },
    { key: "campaigns", label: "Campaigns" },
    { key: "advertisers", label: "Advertisers" },
    { key: "money", label: "Money", count: ov.refunds || undefined },
    { key: "inventory", label: "Inventory & prices" },
    { key: "reports", label: "Reports" },
    { key: "fraud", label: "Fraud", count: ov.flags || undefined },
    { key: "enquiries", label: "Enquiries", count: ov.enquiries || undefined },
    { key: "settings", label: "Settings" },
  ];
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as string) : "overview";
  return (
    <div>
      <PageHeader
        title="Advertising"
        description="Paid places on Sky Brand for businesses, sellers and outside brands — the inventory, who is advertising, what to approve and what it earns."
        actions={canExport ? <Link href="/admin/ads/export?kind=campaigns" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Download className="size-3.5" /> Export campaigns</Link> : undefined}
      />
      <LinkTabs active={tab} items={TABS.map((t) => ({ ...t, href: t.key === "overview" ? "/admin/ads" : `/admin/ads?tab=${t.key}` }))} />
      {tab === "overview" && <Overview ov={ov} canEdit={canEdit} />}
      {tab === "review" && <ReviewQueue canEdit={canEdit} />}
      {tab === "campaigns" && <Campaigns sp={sp} canEdit={canEdit} />}
      {tab === "advertisers" && <Advertisers sp={sp} canEdit={canEdit} />}
      {tab === "money" && <Money canEdit={canEdit} canApprove={canDelete} canExport={canExport} />}
      {tab === "inventory" && <Inventory canEdit={canEdit} />}
      {tab === "reports" && <Reports sp={sp} canExport={canExport} />}
      {tab === "fraud" && <Fraud canEdit={canEdit} canSuspend={canDelete} />}
      {tab === "enquiries" && <Enquiries canEdit={canEdit} />}
      {tab === "settings" && <Settings canEdit={canEdit} />}
    </div>
  );
}

/* ── Overview ───────────────────────────────────────────────────────────────────────── */
async function Overview({ ov, canEdit }: { ov: Awaited<ReturnType<typeof adsOverview>>; canEdit: boolean }) {
  await purgeAdLogs().catch(() => undefined);
  const [on, selfServe, auto, days, bySlot, top] = await Promise.all([flag("advertising", true), flag("ads_self_serve", true), flag("ads_auto_approve", false), series({}, 30), spendBySlot(30), topAdvertisers(30)]);
  return (
    <div className="space-y-5">
      {!on && <p className="rounded-xl border border-sale/30 bg-sale/10 p-3 text-[13.5px] font-semibold text-sale">Advertising is switched OFF — nothing is shown or charged anywhere on Sky Brand.</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Spent today" value={inr(ov.today.spend)} hint={`${formatCompact(ov.today.imp)} views · ${formatCompact(ov.today.clk)} clicks`} icon={<IndianRupee className="size-4" />} />
        <StatCard label="Spent in 30 days" value={inr(ov.month.spend)} hint={`${ctr(ov.month.imp, ov.month.clk).toFixed(1)}% click rate`} icon={<MousePointerClick className="size-4" />} tone="ok" />
        <StatCard label="Live campaigns" value={ov.live} hint={`${ov.campaigns} in total · ${ov.paused} paused`} icon={<Megaphone className="size-4" />} tone="brand" href="/admin/ads?tab=campaigns&status=approved" />
        <StatCard label="Waiting for review" value={ov.pending} hint="approve within a working day" icon={<BadgeCheck className="size-4" />} tone={ov.pending ? "warn" : "ok"} href="/admin/ads?tab=review" />
        <StatCard label="Advertisers" value={ov.advertisers} hint={`${ov.activeAdvertisers} active`} icon={<Eye className="size-4" />} href="/admin/ads?tab=advertisers" />
        <StatCard label="Money held for advertisers" value={inr(ov.liability)} hint="wallet balances (unspent)" icon={<Wallet className="size-4" />} tone="dark" href="/admin/ads?tab=money" />
        <StatCard label="Top-ups in 30 days" value={inr(ov.topups30)} hint="before GST" icon={<IndianRupee className="size-4" />} tone="ok" />
        <StatCard label="Open fraud flags" value={ov.flags} hint={ov.refunds ? `${ov.refunds} refund request${ov.refunds === 1 ? "" : "s"} (${inr(ov.refundAmount)})` : "no refunds waiting"} icon={<ShieldAlert className="size-4" />} tone={ov.flags ? "sale" : "ok"} href="/admin/ads?tab=fraud" />
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        <SwitchToggle flagKey="advertising" on={on} title="All advertising" hint="The kill switch. Off = no ad is shown, no click or view is charged, on every page and app." danger />
        <SwitchToggle flagKey="ads_self_serve" on={selfServe} title="Self-serve campaigns" hint="Let members create and submit ads themselves. Off = staff create them for advertisers." />
        <SwitchToggle flagKey="ads_auto_approve" on={auto} title="Auto-approve trusted advertisers" hint="Ads from advertisers marked Trusted skip the queue. Everyone else is still reviewed." />
      </div>
      {!canEdit && <p className="text-[12.5px] text-muted">You can look, but only staff with edit rights can change these switches.</p>}
      <Panel title="Spend and clicks — last 30 days">
        {days.some((d) => d.spend || d.clicks) ? <AreaBarChart points={days.map((d) => ({ label: d.day.slice(5), line: d.spend, bar: d.clicks }))} line bars lineLabel="Spend (₹)" barLabel="Clicks" formatLine={(v) => `₹${Math.round(v)}`} /> : <p className="py-10 text-center text-[13.5px] text-muted">No ad has run in the last 30 days.</p>}
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Where the money comes from"><HBarList items={bySlot.map((s) => ({ label: s.label ?? s.slot_key, value: s.spend, sub: `${formatCompact(s.imp)} views · ${formatCompact(s.clk)} clicks` }))} format={inr} /></Panel>
        <Panel title="Biggest advertisers"><HBarList items={top.map((a) => ({ label: a.name, value: a.spend, sub: `${formatCompact(a.imp)} views · ${formatCompact(a.clk)} clicks` }))} format={inr} color="#7c5cff" /></Panel>
      </div>
      <Panel title="Seller Hub click ads (existing system)" action={<Link href="/admin/ads?tab=campaigns&src=seller" className="text-[12.5px] font-semibold text-brand hover:underline">Manage</Link>}>
        <p className="text-[13.5px] text-muted">{ov.seller.live} live · {formatCompact(ov.seller.imp)} views · {formatCompact(ov.seller.clk)} clicks · {inr(ov.seller.spend)} spent. These campaigns keep running from the Seller Hub and also show in matching places above, marked “Sponsored”.</p>
      </Panel>
    </div>
  );
}

/* ── Review queue ───────────────────────────────────────────────────────────────────── */
async function ReviewQueue({ canEdit }: { canEdit: boolean }) {
  const { rows } = await listCampaigns({ status: "pending", pageSize: 50 });
  if (!rows.length) return <Panel><p className="py-10 text-center text-[14px] text-muted">Nothing waiting. New ads appear here the moment an advertiser sends them for review.</p></Panel>;
  return (
    <div className="space-y-4">
      {rows.map((c) => <QueueCard key={c.id} c={c} canEdit={canEdit} />)}
    </div>
  );
}
function QueueCard({ c, canEdit }: { c: CampaignRow; canEdit: boolean }) {
  return (
    <article className="rounded-2xl border border-line bg-white p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <Link href={`/admin/ads/campaigns/${c.id}`} className="text-[15px] font-bold hover:text-brand">{c.name}</Link>
          <p className="text-[12.5px] text-muted"><Link href={`/admin/ads/advertisers/${c.advertiser_id}`} className="font-semibold hover:text-brand">{c.advertiser_name}</Link> · {ROLE_LABEL[c.owner_role] ?? c.owner_role} · {c.slot_label} · {fmtRate(c.price_model, c.rate)} · budget {inr(c.budget_total)} · from {formatDate(c.start_date)}{c.end_date ? ` to ${formatDate(c.end_date)}` : ""}</p>
        </div>
        <Chip s={c.status} />
      </header>
      <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,420px)_1fr]">
        <div className="min-w-0">
          <AdCard ad={{ format: c.format, headline: c.headline, body: c.body, cta: c.cta_label, image: c.image_path, video: c.video_path, advertiser: c.advertiser_name, w: 300, h: 250 }} />
          <p className="mt-2 break-all text-[12px] text-muted">Goes to: <b>{c.link_url || (c.target_type === "none" ? "—" : `${c.target_type} #${c.target_id}`)}</b></p>
        </div>
        {canEdit ? <ReviewPanel id={c.id} status={c.status} compact /> : <p className="text-[13px] text-muted">You can look, but only staff with edit rights can approve.</p>}
      </div>
    </article>
  );
}

/* ── Campaigns ──────────────────────────────────────────────────────────────────────── */
async function Campaigns({ sp, canEdit }: { sp: Record<string, string | undefined>; canEdit: boolean }) {
  const seller = sp.src === "seller";
  const page = Math.max(1, Number(sp.page) || 1);
  const srcTabs = (
    <div className="mb-3 flex gap-2 text-[13px] font-semibold">
      <Link href="/admin/ads?tab=campaigns" className={cn("rounded-full px-3 py-1", !seller ? "bg-brand/10 text-brand" : "text-muted hover:text-ink")}>Sky Ads</Link>
      <Link href="/admin/ads?tab=campaigns&src=seller" className={cn("rounded-full px-3 py-1", seller ? "bg-brand/10 text-brand" : "text-muted hover:text-ink")}>Seller Hub click ads</Link>
    </div>
  );
  if (seller) {
    const rows = await listSellerCampaigns({ status: sp.status, q: sp.q, limit: 100 });
    return (
      <div>
        {srcTabs}
        <form className="mb-3 flex flex-wrap items-center gap-2">
          <input type="hidden" name="tab" value="campaigns" /><input type="hidden" name="src" value="seller" />
          <input name="q" defaultValue={sp.q} placeholder="Search by ad or seller…" className={cn(filterInput, "w-full sm:w-64")} />
          <AutoSubmitSelect name="status" defaultValue={sp.status ?? ""} aria-label="Status"><option value="">Any status</option><option value="active">Active</option><option value="paused">Paused</option><option value="draft">Draft</option><option value="ended">Ended</option></AutoSubmitSelect>
          <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Filter</button>
        </form>
        <Table head={<><th className={th}>Ad</th><th className={th}>Seller</th><th className={th}>Where</th><th className={th}>Status</th><th className={cn(th, "text-right")}>Views</th><th className={cn(th, "text-right")}>Clicks</th><th className={th}>Spend</th><th className={th} /></>}>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-line/60">
              <td className={td}><b>{r.name}</b><span className="block text-[12px] text-muted">{r.type}</span></td>
              <td className={td}>{r.seller_name}<span className="block text-[12px] text-muted">{r.seller_role === "vendor" ? "B2B seller" : "Retail seller"}</span></td>
              <td className={cn(td, "text-muted")}>{r.placement}</td>
              <td className={td}><span className="capitalize">{r.status}</span></td>
              <td className={cn(td, "text-right tabular-nums")}>{r.impressions.toLocaleString("en-IN")}</td>
              <td className={cn(td, "text-right tabular-nums")}>{r.clicks.toLocaleString("en-IN")}</td>
              <td className={cn(td, "tabular-nums")}>{inr(r.spend)} <span className="text-[12px] text-muted">of {inr(r.budget)}</span></td>
              <td className={td}>{canEdit && <SellerCampaignControls id={r.id} status={r.status} />}</td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={8} className="py-10 text-center text-muted">No Seller Hub campaigns.</td></tr>}
        </Table>
      </div>
    );
  }
  const [slots, { rows, total }] = await Promise.all([listSlots(), listCampaigns({ status: sp.status, slot: sp.slot, q: sp.q, page, pageSize: 25 })]);
  return (
    <div>
      {srcTabs}
      <form className="mb-3 flex flex-wrap items-center gap-2">
        <input type="hidden" name="tab" value="campaigns" />
        <input name="q" defaultValue={sp.q} placeholder="Search ad, headline or advertiser…" className={cn(filterInput, "w-full sm:w-64")} />
        <AutoSubmitSelect name="status" defaultValue={sp.status ?? ""} aria-label="Status"><option value="">Any status</option>{CAMPAIGN_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</AutoSubmitSelect>
        <AutoSubmitSelect name="slot" defaultValue={sp.slot ?? ""} aria-label="Place"><option value="">Any place</option>{slots.map((s) => <option key={s.slot_key} value={s.slot_key}>{s.label}</option>)}</AutoSubmitSelect>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Filter</button>
        <span className="ml-auto text-[12.5px] text-muted">{total} campaign{total === 1 ? "" : "s"}</span>
      </form>
      <BulkCampaigns rows={rows} canEdit={canEdit}>
        <Table head={<>{canEdit && <th className={th} />}<th className={th}>Ad</th><th className={th}>Advertiser</th><th className={th}>Place</th><th className={th}>Status</th><th className={cn(th, "text-right")}>Views</th><th className={cn(th, "text-right")}>Clicks</th><th className={th}>Spend</th></>}>
          {rows.map((c) => (
            <tr key={c.id} className="border-t border-line/60">
              {canEdit && <td className={td}><RowCheck id={c.id} /></td>}
              <td className={td}><Link href={`/admin/ads/campaigns/${c.id}`} className="font-bold hover:text-brand">{c.name}</Link><span className="block max-w-[260px] truncate text-[12px] text-muted">{c.headline}</span></td>
              <td className={td}><Link href={`/admin/ads/advertisers/${c.advertiser_id}`} className="hover:text-brand">{c.advertiser_name}</Link></td>
              <td className={cn(td, "text-muted")}>{c.slot_label}</td>
              <td className={td}><Chip s={c.status} /></td>
              <td className={cn(td, "text-right tabular-nums")}>{c.impressions.toLocaleString("en-IN")}</td>
              <td className={cn(td, "text-right tabular-nums")}>{c.clicks.toLocaleString("en-IN")}<span className="block text-[11px] text-muted">{ctr(c.impressions, c.clicks).toFixed(1)}%</span></td>
              <td className={cn(td, "tabular-nums")}>{inr(c.spend)}<span className="block text-[11px] text-muted">of {inr(c.budget_total)}</span></td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={8} className="py-10 text-center text-muted">No campaigns match.</td></tr>}
        </Table>
      </BulkCampaigns>
      <Pager page={page} total={total} pageSize={25} basePath="/admin/ads" params={{ tab: "campaigns", q: sp.q, status: sp.status, slot: sp.slot }} />
    </div>
  );
}

/* ── Advertisers ────────────────────────────────────────────────────────────────────── */
async function Advertisers({ sp, canEdit }: { sp: Record<string, string | undefined>; canEdit: boolean }) {
  const page = Math.max(1, Number(sp.page) || 1);
  const { rows, total } = await listAdvertisers({ q: sp.q, role: sp.role, status: sp.status, page, pageSize: 25 });
  return (
    <div className="space-y-4">
      {canEdit && <Disclosure title="Add an outside business (not on Sky Brand yet)" open={sp.new === "1"}><AdvertiserForm /></Disclosure>}
      <form className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="tab" value="advertisers" />
        <input name="q" defaultValue={sp.q} placeholder="Search name, e-mail or phone…" className={cn(filterInput, "w-full sm:w-64")} />
        <AutoSubmitSelect name="role" defaultValue={sp.role ?? ""} aria-label="Type"><option value="">Everyone</option>{Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</AutoSubmitSelect>
        <AutoSubmitSelect name="status" defaultValue={sp.status ?? ""} aria-label="Status"><option value="">Any status</option><option value="active">Active</option><option value="suspended">Suspended</option></AutoSubmitSelect>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Filter</button>
        <span className="ml-auto text-[12.5px] text-muted">{total} advertiser{total === 1 ? "" : "s"}</span>
      </form>
      <Table head={<><th className={th}>Advertiser</th><th className={th}>Type</th><th className={cn(th, "text-right")}>Wallet</th><th className={cn(th, "text-right")}>Campaigns</th><th className={cn(th, "text-right")}>Spent</th><th className={th}>Since</th></>}>
        {rows.map((a) => (
          <tr key={a.id} className="border-t border-line/60">
            <td className={td}><Link href={`/admin/ads/advertisers/${a.id}`} className="font-bold hover:text-brand">{a.name}</Link>{a.status === "suspended" && <span className="ml-2 rounded-full bg-sale/10 px-2 py-0.5 text-[11px] font-bold text-sale">Suspended</span>}{a.trusted === 1 && <span className="ml-2 rounded-full bg-ok/10 px-2 py-0.5 text-[11px] font-bold text-ok">Trusted</span>}</td>
            <td className={cn(td, "text-muted")}>{ROLE_LABEL[a.owner_role] ?? a.owner_role}</td>
            <td className={cn(td, "text-right tabular-nums")}>{inr(a.balance)}</td>
            <td className={cn(td, "text-right tabular-nums")}>{a.live}/{a.campaigns}</td>
            <td className={cn(td, "text-right tabular-nums")}>{inr(a.spend)}</td>
            <td className={cn(td, "text-muted")}>{formatDate(a.created_at)}</td>
          </tr>
        ))}
        {!rows.length && <tr><td colSpan={6} className="py-10 text-center text-muted">No advertisers yet. They appear when a member opens Ads, or you add an outside business.</td></tr>}
      </Table>
      <Pager page={page} total={total} pageSize={25} basePath="/admin/ads" params={{ tab: "advertisers", q: sp.q, role: sp.role, status: sp.status }} />
    </div>
  );
}

/* ── Money ──────────────────────────────────────────────────────────────────────────── */
async function Money({ canEdit, canApprove, canExport }: { canEdit: boolean; canApprove: boolean; canExport: boolean }) {
  const [refunds, topups] = await Promise.all([listRefunds({ limit: 40 }), listTopups({ limit: 60 })]);
  return (
    <div className="space-y-5">
      <Panel title="Refund requests" action={canExport ? <Link href="/admin/ads/export?kind=topups" className="text-[12.5px] font-semibold text-brand hover:underline">Export top-ups</Link> : undefined}>
        {refunds.length === 0 ? <p className="py-6 text-center text-[13.5px] text-muted">No refund requests.</p> : (
          <Table head={<><th className={th}>When</th><th className={th}>Advertiser</th><th className={cn(th, "text-right")}>Amount</th><th className={th}>Wallet now</th><th className={th}>Reason</th><th className={th}>Status</th><th className={th} /></>}>
            {refunds.map((r) => (
              <tr key={r.id} className="border-t border-line/60 align-top">
                <td className={cn(td, "whitespace-nowrap text-muted")}>{formatDate(r.requested_at)}</td>
                <td className={td}><Link href={`/admin/ads/advertisers/${r.advertiser_id}`} className="font-semibold hover:text-brand">{r.advertiser_name}</Link></td>
                <td className={cn(td, "text-right font-bold tabular-nums")}>{inr(r.amount)}</td>
                <td className={cn(td, "tabular-nums text-muted")}>{inr(r.balance)}</td>
                <td className={cn(td, "max-w-[220px] text-muted")}>{r.reason || "—"}{r.staff_note && <span className="block text-[12px]">Staff: {r.staff_note}</span>}</td>
                <td className={cn(td, "capitalize")}>{r.status}</td>
                <td className={td}>{canEdit ? <RefundDecision id={r.id} status={r.status} canApprove={canApprove} /> : null}</td>
              </tr>
            ))}
          </Table>
        )}
        {canEdit && !canApprove && <p className="mt-2 text-[12px] text-muted">Approving a refund moves money out, so it needs the highest advertising right.</p>}
      </Panel>
      <Panel title="Wallet top-ups and receipts">
        <Table head={<><th className={th}>Receipt</th><th className={th}>Advertiser</th><th className={cn(th, "text-right")}>Wallet credit</th><th className={cn(th, "text-right")}>GST</th><th className={th}>Status</th><th className={th}>Paid</th></>}>
          {topups.map((t) => (
            <tr key={t.id} className="border-t border-line/60">
              <td className={cn(td, "font-mono text-[12.5px]")}>{t.receipt_no ?? `#${t.id}`}</td>
              <td className={td}><Link href={`/admin/ads/advertisers/${t.advertiser_id}`} className="hover:text-brand">{t.advertiser_name}</Link></td>
              <td className={cn(td, "text-right tabular-nums")}>{inr(t.amount)}</td>
              <td className={cn(td, "text-right tabular-nums text-muted")}>{inr(Math.round(t.amount * t.gst_percent) / 100)} ({t.gst_percent}%)</td>
              <td className={cn(td, "capitalize", t.status === "paid" ? "text-ok" : "text-muted")}>{t.status.replace("_", " ")}</td>
              <td className={cn(td, "text-muted")}>{t.paid_at ? formatDate(t.paid_at) : "—"}</td>
            </tr>
          ))}
          {!topups.length && <tr><td colSpan={6} className="py-8 text-center text-muted">No top-ups yet.</td></tr>}
        </Table>
        <p className="mt-2 text-[12px] text-muted">Online payments credit the wallet by themselves. When no Razorpay keys are set, mark the payment paid in Support → Payments, or record money received offline on the advertiser’s page.</p>
      </Panel>
    </div>
  );
}

/* ── Inventory ──────────────────────────────────────────────────────────────────────── */
async function Inventory({ canEdit }: { canEdit: boolean }) {
  const [slots, hl, since] = await Promise.all([
    listSlots(),
    query<{ slot: string }>("SELECT slot FROM sky_promo_prices ORDER BY slot").then((r) => r.map((x) => x.slot)).catch(() => [] as string[]),
    spendBySlot(30),
  ]);
  const earned = new Map(since.map((s) => [s.slot_key, s]));
  return (
    <div className="space-y-4">
      <p className="text-[13.5px] text-muted">Each place is a spot on Sky Brand where an ad can appear. Changing a price affects new campaigns only — running ads keep the rate they started with. Highlights (free-form boosts) are priced in <Link href="/admin/visibility" className="font-semibold text-brand hover:underline">Visibility</Link>.</p>
      {canEdit && <Disclosure title="Add a new place"><SlotEditor isNew highlightSlots={hl} /></Disclosure>}
      {slots.map((s) => {
        const e = earned.get(s.slot_key);
        return (
          <section key={s.slot_key} className="rounded-2xl border border-line bg-white p-4">
            <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div><h3 className="text-[15px] font-bold">{s.label} <span className="ml-1 font-mono text-[11.5px] font-normal text-muted">{s.slot_key}</span></h3><p className="text-[12.5px] text-muted">{s.location} · {fmtRate(s.price_model, s.price)} · {s.width}×{s.height}px</p></div>
              <p className="text-[12.5px] text-muted">{e ? `${inr(e.spend)} in 30 days · ${formatCompact(e.imp)} views` : "No spend in 30 days"} · {s.is_active ? <span className="font-semibold text-ok">Open</span> : <span className="font-semibold text-sale">Closed</span>}</p>
            </header>
            {canEdit ? <SlotEditor slot={s} highlightSlots={hl} /> : null}
          </section>
        );
      })}
    </div>
  );
}

/* ── Reports ────────────────────────────────────────────────────────────────────────── */
async function Reports({ sp, canExport }: { sp: Record<string, string | undefined>; canExport: boolean }) {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const to = iso.test(sp.to ?? "") ? sp.to! : todayStr();
  const from = iso.test(sp.from ?? "") ? sp.from! : (() => { const d = new Date(); d.setDate(d.getDate() - 29); return d.toLocaleDateString("en-CA"); })();
  const rows = await campaignReport(from, to);
  const sum = rows.reduce((a, r) => ({ imp: a.imp + r.imp, clk: a.clk + r.clk, spend: a.spend + r.spend, invalid: a.invalid + r.invalid }), { imp: 0, clk: 0, spend: 0, invalid: 0 });
  return (
    <div className="space-y-4">
      <form className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="tab" value="reports" />
        <label className="text-[12px] font-semibold text-muted">From<input type="date" name="from" defaultValue={from} className={cn(filterInput, "mt-1 block")} /></label>
        <label className="text-[12px] font-semibold text-muted">To<input type="date" name="to" defaultValue={to} className={cn(filterInput, "mt-1 block")} /></label>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Show</button>
        {canExport && <Link href={`/admin/ads/export?kind=report&from=${from}&to=${to}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Download className="size-3.5" /> CSV</Link>}
      </form>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Views" value={sum.imp.toLocaleString("en-IN")} />
        <StatCard label="Clicks charged" value={sum.clk.toLocaleString("en-IN")} hint={`${ctr(sum.imp, sum.clk).toFixed(2)}% click rate`} tone="ok" />
        <StatCard label="Clicks not charged" value={sum.invalid.toLocaleString("en-IN")} hint="repeat, bot or burst traffic" tone="warn" />
        <StatCard label="Spend" value={inr(sum.spend)} hint={sum.clk ? `${inr(sum.spend / sum.clk)} per click` : undefined} tone="dark" />
      </div>
      <Table head={<><th className={th}>Campaign</th><th className={th}>Advertiser</th><th className={th}>Place</th><th className={th}>Status</th><th className={cn(th, "text-right")}>Views</th><th className={cn(th, "text-right")}>Clicks</th><th className={cn(th, "text-right")}>Not charged</th><th className={cn(th, "text-right")}>Spend</th></>}>
        {rows.map((r) => (
          <tr key={r.id} className="border-t border-line/60">
            <td className={td}><Link href={`/admin/ads/campaigns/${r.id}`} className="font-semibold hover:text-brand">{r.name}</Link></td>
            <td className={cn(td, "text-muted")}>{r.advertiser}</td>
            <td className={cn(td, "text-muted")}>{r.slot}</td>
            <td className={td}><Chip s={r.status} /></td>
            <td className={cn(td, "text-right tabular-nums")}>{r.imp.toLocaleString("en-IN")}</td>
            <td className={cn(td, "text-right tabular-nums")}>{r.clk.toLocaleString("en-IN")}</td>
            <td className={cn(td, "text-right tabular-nums text-muted")}>{r.invalid.toLocaleString("en-IN")}</td>
            <td className={cn(td, "text-right font-bold tabular-nums")}>{inr(r.spend)}</td>
          </tr>
        ))}
        {!rows.length && <tr><td colSpan={8} className="py-10 text-center text-muted">No ad activity in this range.</td></tr>}
      </Table>
    </div>
  );
}

/* ── Fraud ──────────────────────────────────────────────────────────────────────────── */
async function Fraud({ canEdit, canSuspend }: { canEdit: boolean; canSuspend: boolean }) {
  const flags = await listFlags("open", 100);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-[13.5px] text-muted">Repeat clicks, bursts from one network and bots are filtered and never charged. Anything that still looks odd — very high click rates, one network clicking a lot — is flagged here for a person to judge.</p>
        {canEdit && <ScanButton />}
      </div>
      {flags.length === 0 ? <Panel><p className="py-10 text-center text-[14px] text-muted">All clear. No open flags.</p></Panel> : (
        <div className="space-y-3">
          {flags.map((f) => (
            <article key={f.id} className="rounded-2xl border border-line bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[14px] font-bold"><span className={cn("mr-2 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase", f.severity === "high" ? "bg-sale/10 text-sale" : "bg-warn/10 text-warn")}>{f.severity}</span>{f.kind.replace(/_/g, " ")}</p>
                  <p className="mt-1 text-[13px] text-muted">{f.detail}</p>
                  <p className="mt-1 text-[12px] text-muted">{formatDate(f.created_at)}{f.campaign_id ? <> · <Link href={`/admin/ads/campaigns/${f.campaign_id}`} className="font-semibold text-brand hover:underline">{f.campaign_name}</Link></> : null}{f.advertiser_id ? <> · <Link href={`/admin/ads/advertisers/${f.advertiser_id}`} className="font-semibold text-brand hover:underline">{f.advertiser_name}</Link></> : null}</p>
                </div>
                {canEdit && <FlagActions id={f.id} hasCampaign={Boolean(f.campaign_id)} canSuspend={canSuspend} />}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Enquiries ──────────────────────────────────────────────────────────────────────── */
async function Enquiries({ canEdit }: { canEdit: boolean }) {
  const rows = await listEnquiries(undefined, 100);
  if (!rows.length) return <Panel><p className="py-10 text-center text-[14px] text-muted">No enquiries yet. They arrive from the public <Link href="/advertise" className="font-semibold text-brand hover:underline">Advertise with us</Link> page.</p></Panel>;
  return (
    <div className="space-y-3">
      {rows.map((e) => (
        <article key={e.id} className="rounded-2xl border border-line bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[14.5px] font-bold">{e.name}{e.business ? <span className="font-normal text-muted"> · {e.business}</span> : null}</p>
              <p className="text-[12.5px] text-muted">{e.email}{e.phone ? ` · ${e.phone}` : ""}{e.city ? ` · ${e.city}` : ""} · {formatDate(e.created_at)}</p>
              <p className="mt-1 text-[12.5px] text-muted">Budget: {e.budget_band || "not sure"} · Goal: {e.goal || "—"}</p>
              {e.message && <p className="mt-2 max-w-2xl whitespace-pre-line text-[13.5px]">{e.message}</p>}
            </div>
            {e.advertiser_id ? <Link href={`/admin/ads/advertisers/${e.advertiser_id}`} className="text-[12.5px] font-semibold text-brand hover:underline">Open advertiser</Link> : null}
          </div>
          {canEdit && (
            <div className="mt-3 space-y-3 border-t border-line pt-3">
              <EnquiryActions id={e.id} status={e.status} note={e.staff_note} />
              {!e.advertiser_id && <Disclosure title="Turn into an advertiser account"><AdvertiserForm enquiryId={e.id} defaults={{ name: e.business || e.name, contact: e.name, email: e.email, phone: e.phone }} /></Disclosure>}
            </div>
          )}
        </article>
      ))}
    </div>
  );
}

/* ── Settings ───────────────────────────────────────────────────────────────────────── */
async function Settings({ canEdit }: { canEdit: boolean }) {
  const s = await getAdSettings();
  return (
    <Panel title="Advertising rules">
      {canEdit ? <SettingsForm settings={s} help={AD_SETTING_HELP} /> : <p className="text-[13.5px] text-muted">Only staff with edit rights can change these.</p>}
    </Panel>
  );
}
