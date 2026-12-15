import Link from "next/link";
import { notFound } from "next/navigation";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader, Panel, StatCard } from "@/features/admin/components/AdminUI";
import { AreaBarChart } from "@/features/admin/components/Charts";
import { query } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { AD_VIDEOS } from "@/features/seller/ads/queries";
import { getAdvertiser } from "@/features/ads/core";
import { getCampaign, listSlots, reviewLog, series } from "@/features/ads/queries";
import { getAdSettings } from "@/features/ads/settings";
import { ctr, fmtRate, parseTargeting, ROLE_LABEL, STATUS_LABEL, VIEWER_LABEL } from "@/features/ads/types";
import { saveCampaignAsStaffAction } from "@/features/ads/actions";
import { AdCard } from "@/features/ads/components/AdCard";
import { CampaignForm } from "@/features/ads/components/CampaignForm";
import { ReviewPanel } from "@/features/ads/components/AdminForms";

export const metadata = { title: "Campaign · Advertising" };
const inr = (n: number) => `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export default async function AdminCampaignPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("ads", "view");
  const { id } = await params;
  const c = await getCampaign(Number(id));
  if (!c) notFound();
  const [canEdit, adv, days, log, slots, cats, s] = await Promise.all([
    can("ads", "edit"),
    getAdvertiser(c.advertiser_id),
    series({ campaignId: c.id }, 14),
    reviewLog(c.id),
    listSlots(),
    query<{ id: number; name: string }>("SELECT id, name FROM category_list WHERE status = 1 AND delete_flag = 0 AND eb_vendor_id IS NULL ORDER BY sort_order, name"),
    getAdSettings(),
  ]);
  const t = parseTargeting(c.targeting);
  const slot = slots.find((x) => x.slot_key === c.slot_key);
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Advertising" title={c.name} description={`${STATUS_LABEL[c.status]} · ${c.slot_label} · ${fmtRate(c.price_model, c.rate)}`} actions={<Link href="/admin/ads?tab=campaigns" className="text-[13px] font-semibold text-brand hover:underline">← All campaigns</Link>} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Views" value={c.impressions.toLocaleString("en-IN")} />
        <StatCard label="Clicks" value={c.clicks.toLocaleString("en-IN")} hint={`${ctr(c.impressions, c.clicks).toFixed(2)}% click rate`} tone="ok" />
        <StatCard label="Spent" value={inr(c.spend)} hint={`of ${inr(c.budget_total)}`} tone="dark" />
        <StatCard label="Today" value={inr(c.today_spend)} hint={c.daily_budget ? `daily cap ${inr(c.daily_budget)}` : "no daily cap"} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,380px)_1fr]">
        <Panel title="How it looks">
          <AdCard ad={{ format: c.format, headline: c.headline, body: c.body, cta: c.cta_label, image: c.image_path, video: c.video_path, advertiser: c.advertiser_name, w: slot?.width ?? 300, h: slot?.height ?? 250 }} />
          <dl className="mt-4 space-y-1.5 text-[13px]">
            <div className="flex justify-between gap-3"><dt className="text-muted">Advertiser</dt><dd className="text-right font-semibold"><Link className="hover:text-brand" href={`/admin/ads/advertisers/${c.advertiser_id}`}>{c.advertiser_name}</Link> · {ROLE_LABEL[c.owner_role] ?? c.owner_role}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Goes to</dt><dd className="break-all text-right font-semibold">{c.link_url || (c.target_type === "none" ? "—" : `${c.target_type} #${c.target_id}`)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Dates</dt><dd className="text-right font-semibold">{formatDate(c.start_date)}{c.end_date ? ` → ${formatDate(c.end_date)}` : " → open"}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Same visitor sees it</dt><dd className="text-right font-semibold">{c.freq_cap ? `${c.freq_cap}× a day` : "no limit"}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Targeting</dt><dd className="text-right font-semibold">
              {[t.keywords?.length && `keywords: ${t.keywords.join(", ")}`, t.states?.length && `states: ${t.states.join(", ")}`, t.cities?.length && `cities: ${t.cities.join(", ")}`, t.roles?.length && `who: ${t.roles.map((r) => VIEWER_LABEL[r] ?? r).join(", ")}`, t.plans?.length && `plans: ${t.plans.join(", ")}`, t.categories?.length && `${t.categories.length} categories`].filter(Boolean).join(" · ") || "Everyone"}
            </dd></div>
            {c.reject_reason && <div className="rounded-lg bg-sale/10 p-2 text-sale">Sent back: {c.reject_reason}</div>}
            {adv && <div className="flex justify-between gap-3"><dt className="text-muted">Wallet</dt><dd className="font-semibold tabular-nums">{inr(adv.balance)}</dd></div>}
          </dl>
        </Panel>
        <div className="min-w-0 space-y-4">
          {canEdit && <Panel title="Review"><ReviewPanel id={c.id} status={c.status} /></Panel>}
          <Panel title="Last 14 days">
            {days.some((d) => d.spend || d.clicks || d.impressions) ? <AreaBarChart points={days.map((d) => ({ label: d.day.slice(5), line: d.spend, bar: d.clicks }))} line bars lineLabel="Spend (₹)" barLabel="Clicks" formatLine={(v) => `₹${Math.round(v)}`} /> : <p className="py-8 text-center text-[13.5px] text-muted">No activity yet.</p>}
          </Panel>
          <Panel title="History">
            {log.length === 0 ? <p className="text-[13px] text-muted">No history yet.</p> : (
              <ol className="space-y-2 text-[13px]">
                {log.map((l) => <li key={l.id} className="flex flex-wrap gap-x-2"><b className="capitalize">{l.action}</b><span className="text-muted">{formatDate(l.created_at)}{l.staff_name ? ` · ${l.staff_name}` : ""}</span>{l.note && <span className="w-full text-muted">{l.note}</span>}</li>)}
              </ol>
            )}
          </Panel>
        </div>
      </div>
      {canEdit && (
        <Panel title="Edit on the advertiser’s behalf">
          <CampaignForm skin="admin" action={saveCampaignAsStaffAction} slots={slots} videos={AD_VIDEOS} products={[]} categories={cats} canPromoteBrand staff advertiserId={c.advertiser_id} initial={c} minBudget={s.min_campaign_budget} minDaily={s.min_daily_budget} next={`/admin/ads/campaigns/${c.id}`} />
        </Panel>
      )}
    </div>
  );
}
