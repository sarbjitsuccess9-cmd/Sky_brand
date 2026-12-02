import { formatINR } from "@/lib/format";
import { getSeller } from "@/features/seller/identity";
import { getProfile } from "@/features/seller/queries";
import { productRates, productRegions } from "@/features/seller/products/queries";
import { RatesEditor, RegionEditor } from "@/features/seller/products/components/RegionRatesEditors";
import { StoreRulesForm } from "@/features/seller/settings/components/SettingsForms";
import { PageHeader } from "@/features/seller/ui/kit";

export const metadata = { title: "Shipping & regions" };

export default async function SellerShipping() {
  const seller = await getSeller();
  const [profile, rates, regions] = await Promise.all([getProfile(seller), productRates(seller, null), productRegions(seller, null)]);
  return (
    <>
      <PageHeader
        eyebrow="Delivery"
        title="Shipping & regions"
        subtitle="One default courier charge, city-by-city overrides, and where your store is visible. Products can override all of this on their own page."
      />
      <div className="space-y-4">
        <StoreRulesForm rules={profile} />
        <div className="grid gap-4 xl:grid-cols-2">
          <RatesEditor
            productId={0}
            initial={rates}
            title="City & state courier charges"
            storeDefault={`${formatINR(profile.default_courier_charge)}${profile.free_shipping_over !== null ? ` · free over ${formatINR(profile.free_shipping_over)}` : ""}`}
          />
          <RegionEditor productId={0} initial={regions} title="Where your store delivers" subtitle="Applies to every product without its own regions." />
        </div>
      </div>
    </>
  );
}
