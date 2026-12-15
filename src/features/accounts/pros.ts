import "server-only";
import { randomBytes } from "node:crypto";
import { exec, one } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { emitEvent } from "@/features/automation/emit";

// Professional partners = sky_pros (docs/modules/pros.md). They are NOT staff and have no admin authority.
// New applications start as status 'pending'; Sky staff verify them in Admin → Professionals.

export type NewPro = {
  name: string;
  email: string;
  mobile?: string;
  password?: string | null;
  typeKey?: string | null;
  businessName?: string | null;
  registrationNo?: string | null;
  city?: string | null;
  state?: string | null;
  googleId?: string | null;
  avatar?: string | null;
};

export async function proEmailTaken(email: string) {
  return Boolean(await one("SELECT id FROM sky_pros WHERE email = ? AND deleted_at IS NULL LIMIT 1", [email.trim().toLowerCase()]));
}

export async function createPro(input: NewPro): Promise<number> {
  const pass = await hashPassword(input.password || randomBytes(24).toString("hex"));
  const type = (await one<{ type_key: string }>("SELECT type_key FROM sky_pro_types WHERE type_key = ? AND is_active = 1", [input.typeKey ?? ""]))?.type_key
    ?? (await one<{ type_key: string }>("SELECT type_key FROM sky_pro_types WHERE is_active = 1 ORDER BY sort_order LIMIT 1"))?.type_key;
  if (!type) throw new Error("NO_PRO_TYPE");
  const auto = (await one<{ svalue: string }>("SELECT svalue FROM sky_pro_settings WHERE skey = 'auto_verify'"))?.svalue === "1";
  const { insertId } = await exec(
    `INSERT INTO sky_pros (public_code, type_key, name, email, mobile, password, google_id, business_name, registration_no, city, state, avatar, status, verified_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      `TMP-${randomBytes(8).toString("hex")}`,
      type,
      input.name.trim(),
      input.email.trim().toLowerCase(),
      (input.mobile ?? "").trim(),
      pass,
      input.googleId ?? null,
      input.businessName?.trim() || null,
      input.registrationNo?.trim() || null,
      input.city?.trim() || null,
      input.state?.trim() || null,
      input.avatar ?? null,
      auto ? "verified" : "pending",
      auto ? new Date() : null,
    ],
  );
  await exec("UPDATE sky_pros SET public_code = ? WHERE id = ?", [`PRO${1000 + insertId}`, insertId]);
  await emitEvent("user.registered", { userRole: "pro", userId: insertId, name: input.name.trim().split(" ")[0], source: input.googleId ? "google" : "email" }, { role: "pro", id: insertId });
  await emitEvent("pro.applied", { proId: insertId, type }, { role: "pro", id: insertId });
  return insertId;
}
