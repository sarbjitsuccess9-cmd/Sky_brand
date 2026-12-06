import { query } from "@/lib/db";
import { Panel } from "@/features/engine/shared/ui";
import { Card as SellerCard } from "@/features/seller/ui/kit";
import { dailyViews, expirePromotions, freeDaysLeft, myProducts, type Owner } from "../promo";
import { listPromoPrices, listPromotions } from "../queries";
import { getRankSettings } from "../settings";
import { CampaignList, PromoBuilder } from "./PromoBuilder";

/** Buy highlight placements + see campaign results. Used by /engine/promote (variant "engine") and /seller/promote ("seller"). */
export async function PromoBoard({ owner, variant }: { owner: Owner; variant: "engine" | "seller" }) {
  await expirePromotions();
  const settings = await getRankSettings();
  const [prices, products, free, brandViews, rows, categories] = await Promise.all([
    listPromoPrices(true),
    myProducts(owner),
    freeDaysLeft(owner, settings),
    dailyViews(owner, { targetType: "brand", targetId: owner.id }),
    listPromotions({ ownerRole: owner.role, ownerId: owner.id }),
    query<{ id: number; name: string }>("SELECT id, name FROM category_list WHERE status = 1 AND delete_flag = 0 AND eb_vendor_id IS NULL ORDER BY sort_order, name"),
  ]);
  const builder = <PromoBuilder prices={prices} multipliers={settings.scopeMultipliers} products={products} categories={categories} free={free} brandViews={brandViews} />;
  const list = <CampaignList rows={rows} />;
  if (variant === "seller") {
    return (
      <div className="space-y-5">
        <SellerCard title="Get seen first" subtitle="Highlighted listings are labelled Sponsored and shown above the organic results.">{builder}</SellerCard>
        <SellerCard title="Your campaigns" subtitle="Impressions and clicks are counted once per visitor per hour.">{list}</SellerCard>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <Panel title="Get seen first">{builder}</Panel>
      <Panel title="Your campaigns">{list}</Panel>
    </div>
  );
}
