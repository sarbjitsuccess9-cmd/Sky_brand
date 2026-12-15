import { guarded } from "@/features/pdfdesigner/api";
import { saveTemplate } from "@/features/pdfdesigner/service";

export const dynamic = "force-dynamic";

// PUT { title?, doc?, thumb? } — autosave from the editor.
export const PUT = (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  guarded(async (o) => {
    const id = Number((await ctx.params).id);
    const b = (await req.json().catch(() => ({}))) as { title?: string; doc?: unknown; thumb?: string | null };
    await saveTemplate(o, id, b);
    return { savedAt: Date.now() };
  });
