import { NextResponse } from "next/server";
import { can } from "@/features/admin/access";
import { saveStarterDoc } from "@/features/pdfdesigner/admin/service";

export const dynamic = "force-dynamic";

// PUT { doc, title? } — staff autosave while editing a starter template in /admin/pdf (permission: pdf → edit).
export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await can("pdf", "edit"))) return NextResponse.json({ ok: false, error: "You do not have permission to edit starter templates." }, { status: 403 });
  const id = Number((await ctx.params).id);
  const b = (await req.json().catch(() => ({}))) as { doc?: unknown; title?: string };
  const r = await saveStarterDoc(id, b);
  return NextResponse.json(r.ok ? { ok: true, savedAt: Date.now() } : { ok: false, error: r.error }, { status: r.ok ? 200 : 400 });
}
