import { getSeller } from "@/features/seller/identity";
import { DesignerDisabled } from "@/features/pdfdesigner/components/DesignerDisabled";
import { EditorPage } from "@/features/pdfdesigner/components/EditorPage";
import { designerEnabled, ownerFromSeller } from "@/features/pdfdesigner/owner";

export const metadata = { title: "PDF designer · Seller Hub" };

export default async function SellerPdfEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const seller = await getSeller();
  if (!(await designerEnabled())) return <DesignerDisabled />;
  return <EditorPage owner={ownerFromSeller(seller)} id={Number((await params).id)} />;
}
