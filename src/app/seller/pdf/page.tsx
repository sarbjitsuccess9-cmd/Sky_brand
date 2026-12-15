import { getSeller } from "@/features/seller/identity";
import { PageHeader } from "@/features/seller/ui/kit";
import { DesignerHome } from "@/features/pdfdesigner/components/DesignerHome";
import { DesignerDisabled } from "@/features/pdfdesigner/components/DesignerDisabled";
import { designerEnabled, ownerFromSeller } from "@/features/pdfdesigner/owner";

export const metadata = { title: "PDF designer · Seller Hub" };

export default async function SellerPdfPage() {
  const seller = await getSeller();
  return (
    <>
      <PageHeader eyebrow="Design" title="Branded PDFs, made in minutes" subtitle="Catalogues, price lists, brochures and certificates with your logo and details — built right here, no design skills needed." />
      {(await designerEnabled()) ? <DesignerHome owner={ownerFromSeller(seller)} /> : <DesignerDisabled />}
    </>
  );
}
