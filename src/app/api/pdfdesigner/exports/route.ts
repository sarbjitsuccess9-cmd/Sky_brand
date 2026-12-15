import { guarded } from "@/features/pdfdesigner/api";
import { logExport } from "@/features/pdfdesigner/queries";

export const dynamic = "force-dynamic";

// POST { templateId, kind, pages, bytes } — usage log after a download (no file content).
export const POST = (req: Request) =>
  guarded(async (o) => {
    const b = (await req.json().catch(() => ({}))) as { templateId?: number; kind?: string; pages?: number; bytes?: number };
    const kind = b.kind === "png" || b.kind === "bulk" ? b.kind : "pdf";
    await logExport(o, Number(b.templateId) || null, kind, Number(b.pages) || 0, Number(b.bytes) || 0);
    return {};
  });
