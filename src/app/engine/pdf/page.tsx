import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { DesignerHome } from "@/features/pdfdesigner/components/DesignerHome";
import { DesignerDisabled } from "@/features/pdfdesigner/components/DesignerDisabled";
import { designerEnabled, ownerFromEngine } from "@/features/pdfdesigner/owner";

export const metadata = { title: "PDF designer" };

export default async function EnginePdfPage() {
  const { me } = await getEngine();
  return (
    <>
      <PageHeader eyebrow="Build · PDF designer" title="Branded PDFs, made in minutes" description="Catalogues, price lists, brochures, certificates and slides with your logo and details — built right here, no design skills needed." />
      {(await designerEnabled()) ? <DesignerHome owner={ownerFromEngine(me)} /> : <DesignerDisabled />}
    </>
  );
}
