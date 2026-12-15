import { guarded } from "@/features/pdfdesigner/api";
import { listAssets } from "@/features/pdfdesigner/queries";
import { uploadAsset, PdError } from "@/features/pdfdesigner/service";
import { LOGO_SLOTS, type AssetKind, type LogoSlot } from "@/features/pdfdesigner/types";

export const dynamic = "force-dynamic";

// GET  → the signed-in owner's library (pictures by default).
export const GET = (req: Request) =>
  guarded(async (o) => {
    const kind = new URL(req.url).searchParams.get("kind");
    return { assets: await listAssets(o, kind === "logo" || kind === "image" || kind === "pdf" ? kind : "image") };
  });

// POST multipart: file, kind = logo | image | pdf, slot (logos), w/h (picture size measured in the browser, display only).
export const POST = (req: Request) =>
  guarded(async (o) => {
    const fd = await req.formData().catch(() => null);
    if (!fd) throw new PdError("Upload a file.");
    const kind = String(fd.get("kind") ?? "image") as AssetKind;
    if (!["logo", "image", "pdf"].includes(kind)) throw new PdError("Unknown upload type.");
    const slot = String(fd.get("slot") ?? "") as LogoSlot;
    if (kind === "logo" && !LOGO_SLOTS.some((s) => s.key === slot)) throw new PdError("Pick which logo this is (primary, white, icon or partner).");
    const f = fd.get("file");
    const asset = await uploadAsset(o, f instanceof File ? f : null, kind, { slot: kind === "logo" ? slot : undefined, width: Number(fd.get("w")), height: Number(fd.get("h")) });
    return { asset };
  }, 201);
