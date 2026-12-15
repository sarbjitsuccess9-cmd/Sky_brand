import { guarded } from "@/features/pdfdesigner/api";
import { removeAsset } from "@/features/pdfdesigner/service";

export const dynamic = "force-dynamic";

// DELETE → remove one of my pictures (also empties a brand-kit slot that used it).
export const DELETE = (_req: Request, ctx: { params: Promise<{ id: string }> }) =>
  guarded(async (o) => {
    await removeAsset(o, Number((await ctx.params).id));
    return {};
  });
