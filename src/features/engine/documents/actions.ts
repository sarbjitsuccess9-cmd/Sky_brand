"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { saveUpload, UploadError } from "@/lib/storage";
import { field } from "@/lib/utils";
import { engineUid, fail, ok, type ActionResult } from "../shared/context";
import { emitEvent } from "@/features/automation/emit"; // AU
import { mirrorRegistration } from "@/features/docmgmt/core"; // LD

export async function applyRegistrationAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const typeId = Number(field(fd, "registration_type_id"));
  const type = await one<{ id: number; name: string }>("SELECT id, name FROM registration_types WHERE id = ? AND is_active = 1", [typeId]);
  if (!type) return fail("Pick a registration from the list.");
  const open = await one("SELECT id FROM user_registrations WHERE user_id = ? AND registration_type_id = ? AND status IN ('pending','approved','completed')", [uid, typeId]);
  if (open) return fail(`You already have a ${type.name} on file. Check its status in your filings.`);
  let doc: string | null = null;
  try {
    doc = await saveUpload(fd.get("document") as File | null, `documents/${uid}`);
  } catch (e) {
    return fail(e instanceof UploadError ? e.message : "The document couldn't be uploaded.");
  }
  const number = field(fd, "registration_number").slice(0, 100);
  await exec("INSERT INTO user_registrations (user_id, registration_type_id, registration_number, document_path, status, notes) VALUES (?, ?, ?, ?, 'pending', ?)", [
    uid,
    typeId,
    number || null,
    doc,
    field(fd, "notes").slice(0, 1000) || null,
  ]);
  await exec("INSERT INTO eb_messages (user_id, sender, body) VALUES (?, 'user', ?)", [uid, `I've started my ${type.name}${number ? ` (${number})` : ""}. Please review.`]);
  const reg = await one<{ id: number }>("SELECT MAX(id) AS id FROM user_registrations WHERE user_id = ? AND registration_type_id = ?", [uid, typeId]);
  await emitEvent("document.submitted", { registrationId: reg?.id ?? null, type: type.name, userRole: "entrepreneur", userId: uid }, { role: "entrepreneur", id: uid }); // AU
  if (reg?.id) await mirrorRegistration(reg.id, { kind: "client", id: uid }); // LD: the filing becomes a case with a checklist
  revalidatePath("/engine", "layout");
  return ok(`${type.name} submitted — your advisor will review it within one working day`);
}

const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

export async function saveKycAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const gstin = field(fd, "gstin").toUpperCase().replace(/\s/g, "");
  const pan = field(fd, "pan_number").toUpperCase().replace(/\s/g, "");
  const aadhaarRaw = field(fd, "aadhaar_number").replace(/\D/g, "");
  if (gstin && !GSTIN.test(gstin)) return fail("That GSTIN doesn't look right — it should be 15 characters like 27AABCH1234M1Z5.");
  if (pan && !PAN.test(pan)) return fail("PAN should be 10 characters like ABCDE1234F.");
  if (aadhaarRaw && aadhaarRaw.length !== 12) return fail("Aadhaar has 12 digits.");
  const files: Record<string, string | null> = {};
  try {
    for (const k of ["gst_certificate_image", "pan_image", "aadhaar_image"]) files[k] = await saveUpload(fd.get(k) as File | null, `kyc/${uid}`);
  } catch (e) {
    return fail(e instanceof UploadError ? e.message : "Upload failed.");
  }
  await exec(
    `UPDATE eb_vendor_list SET gstin = COALESCE(NULLIF(?, ''), gstin), pan_number = COALESCE(NULLIF(?, ''), pan_number),
       aadhaar_number = COALESCE(NULLIF(?, ''), aadhaar_number),
       gst_certificate_image = COALESCE(?, gst_certificate_image), pan_image = COALESCE(?, pan_image), aadhaar_image = COALESCE(?, aadhaar_image)
     WHERE id = ?`,
    [gstin, pan, aadhaarRaw, files.gst_certificate_image, files.pan_image, files.aadhaar_image, uid],
  );
  revalidatePath("/engine", "layout");
  return ok("Business IDs saved");
}
