import { one } from "@/lib/db";
import { getSeller } from "@/features/seller/identity";
import { getProfile } from "@/features/seller/queries";
import { BankForm, PasswordForm, ProfileForm, StoreRulesForm } from "@/features/seller/settings/components/SettingsForms";
import { PageHeader } from "@/features/seller/ui/kit";

export const metadata = { title: "Settings" };

export default async function SellerSettings() {
  const seller = await getSeller();
  const rules = await getProfile(seller);
  const row =
    seller.role === "vendor"
      ? await one<Record<string, string | null>>("SELECT shop_name, shop_owner, contact, b_type FROM vendor_list WHERE id = ?", [seller.id])
      : await one<Record<string, string | null>>(
          `SELECT name, mobile, company_name, company_address, company_city, company_state, company_pincode, business_category, personal_message, website_url,
                  bank_account_holder_name, bank_name, bank_account_number, bank_ifsc_code, bank_branch, upi_id
           FROM b_vendor_list WHERE id = ?`,
          [seller.id],
        );
  return (
    <>
      <PageHeader eyebrow="Account" title="Settings" subtitle={`${seller.email} · ${seller.role === "vendor" ? "B2B seller" : "Retail seller"}`} />
      <div className="space-y-4">
        <ProfileForm role={seller.role} profile={row ?? {}} />
        <StoreRulesForm rules={rules} />
        {seller.role === "retailer" && <BankForm bank={row ?? {}} />}
        <PasswordForm />
      </div>
    </>
  );
}
