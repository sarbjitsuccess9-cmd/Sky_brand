import "server-only";
import { getSeller } from "../../identity";
import { getServableAds, recordImpressions } from "../serve";
import { listCampaigns } from "../queries";
import { buyerRequestFacets } from "../../leads/queries";
import { RunningAdsClient, type CornerSlide } from "./RunningAdsClient";

// Top-right corner of the Seller Hub: an auto-rotating slider (Sky Brand promos, other sellers'
// "seller corner" ads, and a preview of your own live ads) with a muted looping video ad on top.

const SKY_PROMOS: CornerSlide[] = [
  { key: "sky-ads", kind: "sky", label: "Sky Brand", headline: "₹300 a day can fill your order book", cta: "Run an ad", image: "/media/banners/banner-workspace-glow.jpg", href: "/seller/ads" },
  { key: "sky-leads", kind: "sky", label: "Lead Finder", headline: "Find buyers ready for bulk orders", cta: "Find buyers", image: "/media/banners/banner-b2b-warehouse.jpg", href: "/seller/leads?tab=finder" },
  { key: "sky-ca", kind: "sky", label: "Compliance", headline: "No GST yet? A CA can file it for you", cta: "Hire a CA", image: "/media/business/biz-legal-ca.jpg", href: "/seller/compliance#ca" },
  { key: "sky-meet", kind: "sky", label: "Event", headline: "B2B Buyers Meet — bring your samples", cta: "RSVP", image: "/media/banners/banner-handshake.jpg", href: "/seller/growth#events" },
  { key: "sky-design", kind: "sky", label: "Design studio", headline: "Make scroll-stopping product art in minutes", cta: "Open studio", image: "/media/banners/banner-product-pedestal.jpg", href: "/seller/design" },
];

const SKY_VIDEO = { src: "/media/video/shopping.mp4", poster: "/media/video/shopping.jpg", href: "/seller/ads", label: "Video ads get 3× the clicks" };

export async function RunningAds() {
  const seller = await getSeller();
  const [others, mine, facets] = await Promise.all([
    getServableAds({ placement: "seller_corner", limit: 4, exclude: { role: seller.role, id: seller.id } }).catch(() => []),
    listCampaigns(seller).catch(() => []),
    buyerRequestFacets().catch(() => ({ open: 0, categories: [] as string[] })),
  ]);
  const promos = SKY_PROMOS.map((p) =>
    p.key === "sky-leads" ? { ...p, headline: facets.open ? `${facets.open} buyers want quotes right now` : "Find buyers ready for bulk orders" } : p,
  );
  if (others.length) await recordImpressions(others.map((a) => a.id)).catch(() => undefined);

  const sponsored: CornerSlide[] = others
    .filter((a) => a.type !== "video")
    .map((a) => ({ key: `ad-${a.id}`, kind: "sponsored", label: "Sponsored", headline: a.headline, cta: "View", image: a.image, href: a.href }));
  const own: CornerSlide[] = mine
    .filter((c) => c.status === "active" && c.type !== "video")
    .slice(0, 2)
    .map((c) => ({ key: `own-${c.id}`, kind: "own", label: "Your ad · live", headline: c.headline || c.product_name || c.name, cta: `${c.clicks} clicks`, image: c.image, href: "/seller/ads" }));

  // Interleave so promos, sponsored and your own ads all get airtime.
  const slides: CornerSlide[] = [];
  const pools = [sponsored, own, promos];
  for (let i = 0; slides.length < 7 && pools.some((p) => p[i]); i++) for (const p of pools) if (p[i] && slides.length < 7) slides.push(p[i]!);

  const videoAd = others.find((a) => a.type === "video" && a.video);
  const video = videoAd
    ? { src: videoAd.video!, poster: videoAd.image, href: videoAd.href, label: videoAd.headline }
    : SKY_VIDEO;

  return <RunningAdsClient slides={slides} video={video} />;
}
