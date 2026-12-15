"use server";

import { revalidatePath } from "next/cache";
import { currentOwner, designerEnabled, basePath } from "./owner";
import { assignBrandLogo, deleteTemplate, duplicateTemplate, PdError, renameTemplate, saveBrandText } from "./service";
import { LOGO_SLOTS, type LogoSlot } from "./types";

export type PdResult = { ok: boolean; error?: string; message?: string; id?: number; href?: string } | undefined;

async function run(fn: (o: NonNullable<Awaited<ReturnType<typeof currentOwner>>>) => Promise<PdResult>): Promise<PdResult> {
  try {
    const o = await currentOwner();
    if (!o) return { ok: false, error: "Please sign in again." };
    if (!(await designerEnabled())) return { ok: false, error: "The PDF designer is switched off for now." };
    const r = await fn(o);
    revalidatePath("/engine/pdf");
    revalidatePath("/seller/pdf");
    return r;
  } catch (e) {
    if (e instanceof PdError) return { ok: false, error: e.message };
    console.error("[pdfdesigner]", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

export async function renameDesignAction(id: number, title: string): Promise<PdResult> {
  return run(async (o) => { await renameTemplate(o, id, title); return { ok: true, message: "Renamed." }; });
}

export async function duplicateDesignAction(id: number): Promise<PdResult> {
  return run(async (o) => { const nid = await duplicateTemplate(o, id); return { ok: true, message: "Copy created.", id: nid, href: `${basePath(o)}/${nid}` }; });
}

export async function deleteDesignAction(id: number): Promise<PdResult> {
  return run(async (o) => { await deleteTemplate(o, id); return { ok: true, message: "Design deleted." }; });
}

export async function clearLogoAction(slot: LogoSlot): Promise<PdResult> {
  return run(async (o) => {
    if (!LOGO_SLOTS.some((s) => s.key === slot)) return { ok: false, error: "Unknown logo." };
    await assignBrandLogo(o, slot, null);
    return { ok: true, message: "Logo removed. Designs that use it now show an empty spot." };
  });
}

export async function saveBrandAction(_prev: PdResult, fd: FormData): Promise<PdResult> {
  const g = (k: string) => String(fd.get(k) ?? "").trim();
  return run(async (o) => {
    await saveBrandText(o, { company: g("company"), tagline: g("tagline"), address: g("address"), phone: g("phone"), email: g("email"), website: g("website"), gst: g("gst"), color: g("color"), color2: g("color2") });
    return { ok: true, message: "Brand kit saved — every design now uses these details." };
  });
}
