import Link from "next/link";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { BrandKitForm } from "@/features/pdfdesigner/components/BrandKitForm";
import { DesignerDisabled } from "@/features/pdfdesigner/components/DesignerDisabled";
import { designerEnabled, ownerFromEngine } from "@/features/pdfdesigner/owner";
import { getBrand, getLimits } from "@/features/pdfdesigner/queries";

export const metadata = { title: "PDF brand kit" };

export default async function EnginePdfBrandPage() {
  const { me } = await getEngine();
  const owner = ownerFromEngine(me);
  if (!(await designerEnabled())) return <DesignerDisabled />;
  const [brand, limits] = await Promise.all([getBrand(owner), getLimits(owner.tier)]);
  return (
    <>
      <PageHeader eyebrow="Build · PDF designer" title="Your brand kit" description="Logos and business details that every PDF design fills in for you." actions={<Link href="/engine/pdf" className="inline-flex h-10 items-center rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink">← My designs</Link>} />
      <BrandKitForm brand={brand} maxMb={Math.min(10, limits.max_upload_mb)} />
    </>
  );
}
