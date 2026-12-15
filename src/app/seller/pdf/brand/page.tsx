import { getSeller } from "@/features/seller/identity";
import { LinkBtn, PageHeader } from "@/features/seller/ui/kit";
import { BrandKitForm } from "@/features/pdfdesigner/components/BrandKitForm";
import { DesignerDisabled } from "@/features/pdfdesigner/components/DesignerDisabled";
import { designerEnabled, ownerFromSeller } from "@/features/pdfdesigner/owner";
import { getBrand, getLimits } from "@/features/pdfdesigner/queries";

export const metadata = { title: "PDF brand kit · Seller Hub" };

export default async function SellerPdfBrandPage() {
  const seller = await getSeller();
  const owner = ownerFromSeller(seller);
  if (!(await designerEnabled())) return <DesignerDisabled />;
  const [brand, limits] = await Promise.all([getBrand(owner), getLimits(owner.tier)]);
  return (
    <>
      <PageHeader eyebrow="Design" title="Your brand kit" subtitle="Logos and business details that every PDF design fills in for you." actions={<LinkBtn href="/seller/pdf" variant="outline">← My designs</LinkBtn>} />
      <BrandKitForm brand={brand} maxMb={Math.min(10, limits.max_upload_mb)} />
    </>
  );
}
