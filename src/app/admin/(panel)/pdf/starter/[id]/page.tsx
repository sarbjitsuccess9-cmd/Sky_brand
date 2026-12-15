import { notFound } from "next/navigation";
import { requirePermission } from "@/features/admin/access";
import { Editor } from "@/features/pdfdesigner/components/Editor";
import { fontList } from "@/features/pdfdesigner/components/EditorPage";
import { getStarter, listFonts } from "@/features/pdfdesigner/queries";
import { EMPTY_BRAND, sanitizeDoc, type Limits } from "@/features/pdfdesigner/types";

export const metadata = { title: "Starter template" };

const LIMITS: Limits = { tier: "admin", label: "Staff", max_templates: 999, max_pages: 60, max_assets: 0, max_upload_mb: 10, max_pdf_pages: 0, max_bulk_rows: 0 };

export default async function StarterEditorPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("pdf", "edit");
  const s = await getStarter(Number((await params).id));
  if (!s) notFound();
  let raw: unknown = null;
  try { raw = JSON.parse(s.doc); } catch { /* falls through */ }
  const doc = sanitizeDoc(raw, 60);
  if (!doc) notFound();
  const fonts = await listFonts(false);
  return (
    <Editor
      kind="starter"
      id={s.id}
      title={s.title}
      initialDoc={doc}
      brand={{ ...EMPTY_BRAND, company: "Your Company", tagline: "What you do, in one line", address: "12 Market Road, Your City — 400001", phone: "+91 90000 00000", email: "hello@yourcompany.in", website: "yourcompany.in", gst: "27ABCDE1234F1Z5", logos: {} }}
      assets={[]}
      limits={LIMITS}
      fonts={fontList(fonts.map((f) => f.font_key))}
      backHref="/admin/pdf?tab=starters"
      brandHref="/admin/pdf"
      saveUrl={`/api/pdfdesigner/starters/${s.id}`}
      uploadsEnabled={false}
    />
  );
}
