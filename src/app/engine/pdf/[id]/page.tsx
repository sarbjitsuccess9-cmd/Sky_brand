import { getEngine } from "@/features/engine/shared/context";
import { DesignerDisabled } from "@/features/pdfdesigner/components/DesignerDisabled";
import { EditorPage } from "@/features/pdfdesigner/components/EditorPage";
import { designerEnabled, ownerFromEngine } from "@/features/pdfdesigner/owner";

export const metadata = { title: "PDF designer" };

export default async function EnginePdfEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { me } = await getEngine();
  if (!(await designerEnabled())) return <DesignerDisabled />;
  return <EditorPage owner={ownerFromEngine(me)} id={Number((await params).id)} />;
}
