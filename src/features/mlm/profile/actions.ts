"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exec, one } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { hashPassword } from "@/lib/password";
import { saveUpload, UploadError } from "@/lib/storage";
import { allowShared } from "@/lib/rateLimit";
import { networkEmailTaken } from "@/features/accounts/network";
import { issueOtp, verifyOtp } from "./otp";
import { encryptSensitive } from "@/features/funding/crypto";
import { checkCurrentPassword, revealBiometrics, saveProfileCols } from "./queries";
import { revokeDevice, revokeOtherDevices } from "./sessions";
import { aboutSchema, cardDesignSchema, contactSchema, emailConfirmSchema, emailRequestSchema, passwordSchema, payoutSchema, prefsSchema, privacySchema, requestSchema } from "./schemas";

export type ProfileState = { ok?: boolean; error?: string; message?: string; sentTo?: string; devNote?: string; url?: string; needsPassword?: boolean; reveal?: { aadhaar: string; pan: string } } | undefined;

const guard = () => requireRole("network", "/network/profile");
const str = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string) : "");
const flag = (fd: FormData, k: string) => fd.get(k) === "1";
const firstIssue = (e: { issues: { message: string }[] }) => e.issues[0]?.message ?? "Please check the form.";
const done = (message: string): ProfileState => {
  revalidatePath("/network", "layout");
  return { ok: true, message };
};
/** "Verify your password" step: every sensitive save carries the member's CURRENT password and it is checked here, on the server. */
async function gate(uid: number, fd: FormData): Promise<ProfileState | null> {
  const r = await checkCurrentPassword(uid, str(fd, "confirm_password"));
  if (r === "ok") return null;
  const error = r === "limited" ? "Too many tries. Please wait a few minutes." : r === "none" ? "Enter your current password to continue. (Signed up with Google? Set a password first under Security → Change password.)" : "That password isn't right.";
  return { error, needsPassword: true };
}
/** Blank means "leave as is" for sensitive payout fields; everything else overwrites. */
const keepIfBlank = (v: string | null, col: string, cols: Record<string, string | null>) => {
  if (v !== null) cols[col] = v;
};

export async function saveAboutAction(_p: ProfileState, fd: FormData): Promise<ProfileState> {
  const s = await guard();
  const r = aboutSchema.safeParse(Object.fromEntries(fd.entries()));
  if (!r.success) return { error: firstIssue(r.error) };
  const denied = await gate(s.uid, fd);
  if (denied) return denied;
  const d = r.data;
  const cols: Record<string, string | number | null> = {
    display_name: d.display_name,
    headline: d.headline,
    bio: d.bio,
    dob: d.dob,
    socials: JSON.stringify({ instagram: d.instagram ?? "", youtube: d.youtube ?? "", facebook: d.facebook ?? "", linkedin: d.linkedin ?? "", x: d.x ?? "", website: d.website ?? "" }),
  };
  // Aadhaar / PAN: blank keeps the saved value; a new one is encrypted (AES-GCM) and only the last 4 are kept readable.
  if (d.aadhaar) Object.assign(cols, { aadhaar_enc: encryptSensitive(d.aadhaar), aadhaar_last4: d.aadhaar.slice(-4) });
  if (d.pan) Object.assign(cols, { pan_enc: encryptSensitive(d.pan), pan_last4: d.pan.slice(-4) });
  await exec("UPDATE m_vendor_list SET mobile = ? WHERE id = ?", [d.mobile, s.uid]);
  await saveProfileCols(s.uid, cols);
  return done("Your information is saved.");
}

export async function saveContactAction(_p: ProfileState, fd: FormData): Promise<ProfileState> {
  const s = await guard();
  const r = contactSchema.safeParse(Object.fromEntries(fd.entries()));
  if (!r.success) return { error: firstIssue(r.error) };
  const denied = await gate(s.uid, fd);
  if (denied) return denied;
  const d = r.data;
  await exec(
    "UPDATE m_vendor_list SET address_line1 = ?, address_line2 = ?, city = ?, state = ?, pincode = ? WHERE id = ?",
    [d.address_line1, d.address_line2, d.city, d.state, d.pincode, s.uid],
  );
  await saveProfileCols(s.uid, { whatsapp: d.whatsapp, alt_mobile: d.alt_mobile });
  return done("Contact details saved.");
}

export async function savePayoutAction(_p: ProfileState, fd: FormData): Promise<ProfileState> {
  const s = await guard();
  const r = payoutSchema.safeParse(Object.fromEntries(fd.entries()));
  if (!r.success) return { error: firstIssue(r.error) };
  const denied = await gate(s.uid, fd);
  if (denied) return denied;
  const d = r.data;
  // Account number and IFSC are masked on screen, so a blank box keeps what is already saved.
  const cols: Record<string, string | null> = { nominee_name: d.nominee_name, nominee_relation: d.nominee_relation, bank_account_holder_name: d.bank_account_holder_name, bank_name: d.bank_name, bank_branch: d.bank_branch, upi_id: d.upi_id };
  keepIfBlank(d.bank_account_number, "bank_account_number", cols);
  keepIfBlank(d.bank_ifsc_code, "bank_ifsc_code", cols);
  const names = Object.keys(cols);
  await exec(`UPDATE m_vendor_list SET ${names.map((n) => `${n} = ?`).join(", ")} WHERE id = ?`, [...names.map((n) => cols[n]), s.uid]);
  return done("Payout and nominee details saved.");
}

export async function savePrivacyAction(_p: ProfileState, fd: FormData): Promise<ProfileState> {
  const s = await guard();
  const r = privacySchema.safeParse({
    show_photo: flag(fd, "show_photo"),
    show_name: flag(fd, "show_name"),
    show_city: flag(fd, "show_city"),
    show_phone: flag(fd, "show_phone"),
    tree_visibility: str(fd, "tree_visibility"),
    profile_visibility: str(fd, "profile_visibility"),
    tag_permission: str(fd, "tag_permission"),
    show_email: flag(fd, "show_email"),
    allow_follow: flag(fd, "allow_follow"),
  });
  if (!r.success) return { error: firstIssue(r.error) };
  const d = r.data;
  await saveProfileCols(s.uid, { show_photo: +d.show_photo, show_name: +d.show_name, show_city: +d.show_city, show_phone: +d.show_phone, tree_visibility: d.tree_visibility, profile_visibility: d.profile_visibility, tag_permission: d.tag_permission, show_email: +d.show_email, allow_follow: +d.allow_follow });
  return done("Privacy settings saved.");
}

export async function savePrefsAction(_p: ProfileState, fd: FormData): Promise<ProfileState> {
  const s = await guard();
  const notify = Object.fromEntries(["email_orders", "email_payouts", "email_team", "email_news", "sms_alerts", "whatsapp_updates"].map((k) => [k, flag(fd, k)]));
  const r = prefsSchema.safeParse({ language: str(fd, "language"), theme: str(fd, "theme"), notify });
  if (!r.success) return { error: firstIssue(r.error) };
  await saveProfileCols(s.uid, { language: r.data.language, theme: r.data.theme, notify_json: JSON.stringify(r.data.notify) });
  return done("Preferences saved.");
}

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

/** Avatar / banner upload (no cropper: the picture is shown with object-fit: cover). `remove=1` clears it. */
export async function uploadProfileImageAction(_p: ProfileState, fd: FormData): Promise<ProfileState> {
  const s = await guard();
  const kind = str(fd, "kind") === "banner" ? "banner" : "avatar";
  const col = kind === "banner" ? "banner_url" : "avatar_url";
  if (flag(fd, "remove")) {
    await saveProfileCols(s.uid, { [col]: null });
    return done(kind === "banner" ? "Banner removed." : "Photo removed.");
  }
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a picture first." };
  if (!IMAGE_TYPES.has(file.type)) return { error: "Upload a JPG, PNG, WebP or GIF picture." };
  if (!await allowShared(`mlm-img:${s.uid}`, 20, 60 * 60_000)) return { error: "Too many uploads. Try again in a while." };
  try {
    const url = await saveUpload(file, `mlm/${kind}s`);
    await saveProfileCols(s.uid, { [col]: url });
    return { ...done(kind === "banner" ? "Banner updated." : "Photo updated."), url: url ?? undefined };
  } catch (e) {
    if (e instanceof UploadError) return { error: e.message };
    throw e;
  }
}

export async function saveCardDesignAction(design: unknown): Promise<ProfileState> {
  const s = await guard();
  const r = cardDesignSchema.safeParse(design);
  if (!r.success) return { error: "That design isn't valid." };
  await saveProfileCols(s.uid, { card_design: JSON.stringify(r.data) });
  return { ok: true, message: "Card design saved." };
}

/* ── Password: email code, then new password ─────────────────────────────────────────── */

async function me(id: number) {
  return one<{ name: string; email: string | null }>("SELECT name, email FROM m_vendor_list WHERE id = ? LIMIT 1", [id]);
}

export async function requestPasswordCodeAction(): Promise<ProfileState> {
  const s = await guard();
  const m = await me(s.uid);
  if (!m?.email) return { error: "Add an email address first (Security → Email), then you can change your password." };
  const r = await issueOtp({ memberId: s.uid, purpose: "password", to: m.email });
  return r.ok ? { ok: true, sentTo: r.sentTo, devNote: r.devNote, message: `We sent a 6-digit code to ${r.sentTo}. It works for 10 minutes.` } : { error: r.error };
}

export async function changePasswordAction(_p: ProfileState, fd: FormData): Promise<ProfileState> {
  const s = await guard();
  const r = passwordSchema.safeParse({ code: str(fd, "code"), password: str(fd, "password"), confirm: str(fd, "confirm") });
  if (!r.success) return { error: firstIssue(r.error) };
  const pw = await checkCurrentPassword(s.uid, str(fd, "current_password")); // current password AND the email code
  if (pw !== "ok") return { error: pw === "limited" ? "Too many tries. Please wait a few minutes." : "Your current password isn't right." };
  const v = await verifyOtp({ memberId: s.uid, purpose: "password", code: r.data.code });
  if (!v.ok) return { error: v.error };
  await exec("UPDATE m_vendor_list SET password = ? WHERE id = ?", [await hashPassword(r.data.password), s.uid]);
  await revokeOtherDevices(s.uid); // everyone else has to sign in with the new password
  return { ok: true, message: "Password changed. Other devices were signed out." };
}

/* ── Email: code goes to the NEW address ─────────────────────────────────────────────── */

export async function requestEmailCodeAction(_p: ProfileState, fd: FormData): Promise<ProfileState> {
  const s = await guard();
  const r = emailRequestSchema.safeParse({ email: str(fd, "email").trim().toLowerCase() });
  if (!r.success) return { error: firstIssue(r.error) };
  const cur = await me(s.uid);
  if (cur?.email?.toLowerCase() === r.data.email) return { error: "That's already your email." };
  if (await networkEmailTaken(r.data.email)) return { error: "That email belongs to another account." };
  const o = await issueOtp({ memberId: s.uid, purpose: "email", to: r.data.email, newEmail: r.data.email });
  return o.ok ? { ok: true, sentTo: o.sentTo, devNote: o.devNote, message: `Code sent to ${o.sentTo}.` } : { error: o.error };
}

export async function confirmEmailAction(_p: ProfileState, fd: FormData): Promise<ProfileState> {
  const s = await guard();
  const r = emailConfirmSchema.safeParse({ email: str(fd, "email").trim().toLowerCase(), code: str(fd, "code") });
  if (!r.success) return { error: firstIssue(r.error) };
  const v = await verifyOtp({ memberId: s.uid, purpose: "email", code: r.data.code, newEmail: r.data.email });
  if (!v.ok) return { error: v.error };
  if (await networkEmailTaken(r.data.email)) return { error: "That email belongs to another account." };
  await exec("UPDATE m_vendor_list SET email = ? WHERE id = ?", [r.data.email, s.uid]);
  return done("Email updated.");
}

/* ── Devices ─────────────────────────────────────────────────────────────────────────── */

export async function revokeDeviceAction(id: number): Promise<ProfileState> {
  const s = await guard();
  if (!Number.isInteger(id) || id <= 0) return { error: "Unknown device." };
  await revokeDevice(s.uid, id);
  revalidatePath("/network/profile");
  return { ok: true, message: "Signed that device out." };
}

export async function signOutOthersAction(): Promise<ProfileState> {
  const s = await guard();
  await revokeOtherDevices(s.uid);
  revalidatePath("/network/profile");
  return { ok: true, message: "Every other device is signed out." };
}

export async function signOutAllAction() {
  const s = await guard();
  await revokeOtherDevices(s.uid);
  redirect("/network/profile/signout");
}

/* ── Signature (PNG drawn on the canvas) ─────────────────────────────────────────────── */

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const MAX_SIGNATURE = 300 * 1024;

export async function saveSignatureAction(_p: ProfileState, fd: FormData): Promise<ProfileState> {
  const s = await guard();
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Draw your signature first." };
  if (file.type !== "image/png" || file.size > MAX_SIGNATURE) return { error: "The signature must be a PNG under 300 KB." };
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (!PNG_MAGIC.every((b, i) => head[i] === b)) return { error: "That isn't a valid PNG picture." };
  const denied = await gate(s.uid, fd);
  if (denied) return denied;
  if (!await allowShared(`mlm-sig:${s.uid}`, 10, 60 * 60_000)) return { error: "Too many changes. Try again in a while." };
  const url = await saveUpload(file, "mlm/signatures"); // random file name; the owner is always the session's member
  await saveProfileCols(s.uid, { signature_url: url });
  return { ...done("Signature saved."), url: url ?? undefined };
}

export async function removeSignatureAction(_p: ProfileState, fd: FormData): Promise<ProfileState> {
  const s = await guard();
  const denied = await gate(s.uid, fd);
  if (denied) return denied;
  await saveProfileCols(s.uid, { signature_url: null });
  return done("Signature removed.");
}

/** "Reveal after password check": returns the full Aadhaar / PAN once, to this member only. */
export async function revealBiometricsAction(_p: ProfileState, fd: FormData): Promise<ProfileState> {
  const s = await guard();
  const denied = await gate(s.uid, fd);
  if (denied) return denied;
  return { ok: true, reveal: await revealBiometrics(s.uid) };
}

/* ── Transfer ownership / delete account: REQUESTS only (staff decide; nothing is destroyed here) ── */

export async function requestAccountChangeAction(_p: ProfileState, fd: FormData): Promise<ProfileState> {
  const s = await guard();
  const r = requestSchema.safeParse({ kind: str(fd, "kind"), note: str(fd, "note"), new_owner_email: str(fd, "new_owner_email") });
  if (!r.success) return { error: firstIssue(r.error) };
  const denied = await gate(s.uid, fd);
  if (denied) return denied;
  const open = await one("SELECT id FROM mlm_member_requests WHERE member_id = ? AND kind = ? AND status = 'pending'", [s.uid, r.data.kind]);
  if (open) return { error: "You already have a pending request of this kind. Our team will contact you." };
  if (!await allowShared(`mlm-req:${s.uid}`, 3, 24 * 60 * 60_000)) return { error: "Too many requests today." };
  await exec("INSERT INTO mlm_member_requests (member_id, kind, note, new_owner_email) VALUES (?, ?, ?, ?)", [s.uid, r.data.kind, r.data.note, r.data.new_owner_email]);
  revalidatePath("/network/profile");
  return { ok: true, message: r.data.kind === "delete" ? "Request sent. If approved, your data is kept for 15 days before it is cleared." : "Request sent. Our team will verify both of you before anything changes." };
}

export async function cancelAccountRequestAction(id: number): Promise<ProfileState> {
  const s = await guard();
  await exec("UPDATE mlm_member_requests SET status = 'cancelled', decided_at = NOW() WHERE id = ? AND member_id = ? AND status = 'pending'", [id, s.uid]);
  revalidatePath("/network/profile");
  return { ok: true, message: "Request cancelled." };
}
