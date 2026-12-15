import { guarded } from "@/features/pdfdesigner/api";
import { basePath } from "@/features/pdfdesigner/owner";
import { createTemplate, PdError, type CreateInput } from "@/features/pdfdesigner/service";

export const dynamic = "force-dynamic";

// POST { mode: "blank", w, h, kind } | { mode: "starter", starterId } | { mode: "pdf", assetId, sizes } → { id, href }
export const POST = (req: Request) =>
  guarded(async (o) => {
    const b = (await req.json().catch(() => null)) as (CreateInput & Record<string, unknown>) | null;
    if (!b || !["blank", "starter", "pdf"].includes(String(b.mode))) throw new PdError("Choose how to start.");
    const id = await createTemplate(o, b);
    return { id, href: `${basePath(o)}/${id}` };
  }, 201);
