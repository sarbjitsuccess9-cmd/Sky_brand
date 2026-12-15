import { BarChart3, Eye, IndianRupee, Megaphone, MousePointerClick, ShoppingBag } from "lucide-react";
import { getSeller } from "@/features/seller/identity";
import { Badge, Card, EmptyState, LinkBtn, Meter, PageHeader, Stat, Table, Thumb } from "@/features/seller/ui/kit";
import { myProductOptions } from "@/features/seller/ads/products";
import { AD_PLACEMENTS, AD_TYPES, AD_VIDEOS, adSeries, listCampaigns } from "@/features/seller/ads/queries";
import { AdChart } from "@/features/seller/ads/components/AdChart";
import { CampaignControls, CreateCampaign } from "@/features/seller/ads/components/AdsManager";
import { formatDate, formatINR } from "@/lib/format";

export const metadata = { title: "Ads · Seller Hub" };

const STATUS_TONE = { active: "success", paused: "warning", draft: "secondary", ended: "secondary" } as const;

export default async function AdsPage() {
  const seller = await getSeller();
  const [campaigns, series, products] = await Promise.all([listCampaigns(seller), adSeries(seller, 14), myProductOptions(seller)]);

  const sum = (k: "impressions" | "clicks" | "spend" | "ad_orders" | "ad_revenue") => campaigns.reduce((s, c) => s + Number(c[k]), 0);
  const impressions = sum("impressions");
  const clicks = sum("clicks");
  const spend = sum("spend");
  const adSales = sum("ad_revenue");
  const ctr = impressions ? (clicks / impressions) * 100 : 0;
  const roas = spend ? adSales / spend : 0;
  const live = campaigns.filter((c) => c.status === "active").length;
  const spark = (k: "clicks" | "impressions" | "spend") => series.map((p) => p[k]);

  return (
    <>
      <PageHeader
        eyebrow="Ads"
        title="Put your products where buyers look first"
        subtitle="Banner, slider and video ads on the home page, categories, search — or in other sellers' hubs. You only pay for clicks."
        actions={<><LinkBtn href="/seller/ads/sky" variant="outline">Sky Ads wallet &amp; places</LinkBtn><Badge tone={live ? "success" : "secondary"}>{live} live</Badge></>}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Impressions" value={impressions.toLocaleString("en-IN")} icon={<Eye className="size-5" />} tone="info" spark={spark("impressions")} hint="all time" />
        <Stat label="Clicks" value={clicks.toLocaleString("en-IN")} icon={<MousePointerClick className="size-5" />} spark={spark("clicks")} hint={`${ctr.toFixed(1)}% CTR`} />
        <Stat label="Spend" value={formatINR(spend)} icon={<IndianRupee className="size-5" />} tone="warning" spark={spark("spend")} hint="charged per click" />
        <Stat label="Ad sales" value={formatINR(adSales)} icon={<ShoppingBag className="size-5" />} tone="success" hint={`${sum("ad_orders")} orders`} />
        <Stat label="Return on ad spend" value={roas ? `${roas.toFixed(1)}×` : "—"} icon={<BarChart3 className="size-5" />} tone="primary" hint="sales ÷ spend" />
      </div>

      <Card className="mt-5" title="Last 14 days" subtitle="Clicks and impressions across all your campaigns">
        <AdChart points={series} />
      </Card>

      <Card className="mt-5" title={<span className="inline-flex items-center gap-2"><Megaphone className="ph-primary size-4" /> Create an ad</span>} subtitle="Takes a minute. Pause or end it any time.">
        <CreateCampaign products={products} types={AD_TYPES} placements={AD_PLACEMENTS} videos={AD_VIDEOS} />
      </Card>

      <Card className="mt-5" title="Your campaigns" subtitle="Which ads run, where, and how they're doing" bodyClassName="pt-1">
        {campaigns.length ? (
          <Table>
            <thead>
              <tr>
                <th>Campaign</th>
                <th>Where</th>
                <th>Status</th>
                <th className="text-right">Impr.</th>
                <th className="text-right">Clicks</th>
                <th className="text-right">CTR</th>
                <th>Budget used</th>
                <th className="text-right">Ad sales</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {campaigns.map((c) => {
                const cctr = c.impressions ? (c.clicks / c.impressions) * 100 : 0;
                return (
                  <tr key={c.id}>
                    <td>
                      <div className="flex min-w-[220px] items-center gap-3">
                        <Thumb src={c.image} size={48} />
                        <div className="min-w-0">
                          <p className="ph-strong truncate font-extrabold">{c.name}</p>
                          <p className="ph-muted truncate text-[12px]">
                            {AD_TYPES.find((t) => t.value === c.type)?.label} · {formatDate(c.start_date)}
                            {c.end_date ? ` → ${formatDate(c.end_date)}` : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap">{AD_PLACEMENTS.find((p) => p.value === c.placement)?.label}</td>
                    <td>
                      <Badge tone={STATUS_TONE[c.status]}>{c.status}</Badge>
                    </td>
                    <td className="text-right tabular-nums">{c.impressions.toLocaleString("en-IN")}</td>
                    <td className="text-right tabular-nums">{c.clicks.toLocaleString("en-IN")}</td>
                    <td className="text-right tabular-nums">{cctr.toFixed(1)}%</td>
                    <td className="min-w-[150px]">
                      <Meter value={c.spend} max={c.budget} tone={c.spend >= c.budget ? "danger" : "primary"} />
                      <p className="ph-muted mt-1 text-[11.5px] tabular-nums">
                        {formatINR(c.spend)} of {formatINR(c.budget)} · today {formatINR(c.today_spend)}/{formatINR(c.daily_cap)}
                      </p>
                    </td>
                    <td className="text-right tabular-nums">
                      {c.product_id ? (
                        <>
                          <span className="ph-strong font-bold">{formatINR(c.ad_revenue)}</span>
                          <span className="ph-muted block text-[11.5px]">{c.ad_orders} orders</span>
                        </>
                      ) : (
                        <span className="ph-faint">—</span>
                      )}
                    </td>
                    <td>
                      <CampaignControls id={c.id} status={c.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        ) : (
          <EmptyState icon={<Megaphone className="size-6" />} title="No ads yet" body="Start small: ₹300 a day on your best seller is enough to learn what works." />
        )}
      </Card>
    </>
  );
}
