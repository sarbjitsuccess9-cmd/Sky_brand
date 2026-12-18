"use server";

import { getAuthOptions } from "@/features/devstudio/queries";
import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import { env } from "@/lib/env";
import { hashPassword, verifyPassword } from "@/lib/password";
import { allowShared, clientIp } from "@/lib/rateLimit";
import { createSession, destroySession, getSession } from "@/lib/session";
import { field } from "@/lib/utils";
import { safePath } from "@/lib/safeRedirect";
import { checkPassword } from "@/lib/passwordPolicy";
import { revokeSessionsFor } from "@/lib/sessionRevoke";
import { USER_TYPES, homeFor, inSentence, parseRole, userType, type PublicRole } from "./userTypes";
import { sendMail } from "./mail";
import { findResetToken, sha256 } from "./reset";
import { findByEmail, findForLogin, getAccount, setPassword, touchLogin, type Account } from "@/features/accounts/registry";
import { authenticateStaff, recordStaffLogin, requestMeta } from "@/features/admin/staff/login";
import { noteStaffDevice } from "@/features/admin/staff/devices";
import { auditAs } from "@/features/admin/audit";
import { createCustomer } from "@/features/accounts/customers";
import { activeProgramFor } from "@/features/programs/lookup";
import { alreadyRegistered } from "@/features/programs/programs";
import { createEntrepreneur } from "@/features/accounts/entrepreneurs";
import { createVendor } from "@/features/accounts/vendors";
import { createRetailer, RETAIL_BUSINESS_TYPES } from "@/features/accounts/retailers";
import { createNetworkMember, findSponsor } from "@/features/accounts/network";
import { networkHasMembers } from "@/features/mlm/engine";
import { listJoinProducts } from "@/features/mlm/queries";
import { createJoinOrder } from "@/features/mlm/orders";
import { createFranchise } from "@/features/accounts/franchise";
import { createPro } from "@/features/accounts/pros";
import { flag } from "@/features/admin/flags";

export type AuthState = { error?: string; ok?: boolean; message?: string; fields?: Record<string, string> } | undefined;

const MINUTE = 60_000;
let dummy: Promise<string> | null = null;
const dummyHash = () => (dummy ??= hashPassword(`not-a-password-${randomBytes(8).toString("hex")}`));

const safeNext = (next: string, fallback: string) => safePath(next, fallback);

async function signIn(role: PublicRole, a: Pick<Account, "id" | "name" | "email">) {
  await touchLogin(role, a.id, await clientIp());
  await createSession({ uid: a.id, role, name: a.name || a.email.split("@")[0] || "Friend", email: a.email });
}

/* ── Sign in ──────────────────────────────────────────────────────────────────────────── */

/**
 * One login for every account type. The picked type is tried first; if nothing matches there,
 * the other tables are tried too, so choosing the wrong card still gets people in.
 */
export async function loginAction(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const login = field(fd, "email").toLowerCase();
  const password = field(fd, "password");
  const as = parseRole(field(fd, "as"));
  const fields = { email: login, as };
  if (!login || !password) return { error: "Enter your email and password.", fields };

  const ip = await clientIp();
  if (!await allowShared(`login:ip:${ip}`, 30, 10 * MINUTE) || !await allowShared(`login:id:${login}`, 8, 10 * MINUTE)) {
    return { error: "Too many attempts. Take a breath and try again in a few minutes.", fields };
  }

  const order: PublicRole[] = [as, ...USER_TYPES.map((t) => t.role).filter((r) => r !== as)];
  let tried = 0;
  for (const role of order) {
    for (const a of await findForLogin(role, login)) {
      tried++;
      const v = await verifyPassword(password, a.password);
      if (!v.ok) continue;
      if (!a.active) {
        return { error: a.blocked_reason || "This account is paused right now. Talk to us at /support and we'll sort it out.", fields };
      }
      if (v.needsRehash) await setPassword(role, a.id, await hashPassword(password));
      await signIn(role, a);
      redirect(safeNext(field(fd, "next"), homeFor(role)));
    }
  }
  if (!tried) await verifyPassword(password, await dummyHash()); // an unknown e-mail costs the same time as a wrong password (no timing hint)
  return { error: "That email and password don't match an account. Check them or reset your password.", fields };
}

/* ── Sign up ──────────────────────────────────────────────────────────────────────────── */

const base = {
  name: z.string().trim().min(2, "Tell us your name.").max(100),
  email: z.email("Enter a valid email address.").max(100),
  mobile: z.string().trim().regex(/^[0-9+\s-]{8,15}$/, "Enter a valid mobile number."),
  password: z.string().min(8, "Use at least 8 characters for your password.").max(200),
};
const optionalText = (max: number) => z.string().trim().max(max).optional().transform((v) => v || undefined);

const schemas = {
  customer: z.object({ ...base, mobile: base.mobile.or(z.literal("")) }),
  entrepreneur: z.object({ ...base, businessName: optionalText(200) }),
  vendor: z.object({ ...base, shopName: z.string().trim().min(2, "What's your business called?").max(200), shopTypeId: z.coerce.number().int().optional() }),
  retailer: z.object({ ...base, companyName: optionalText(200), businessType: z.enum(RETAIL_BUSINESS_TYPES).optional(), city: optionalText(50) }),
  network: z.object({ ...base, sponsor: optionalText(50), position: z.enum(["left", "right"]).optional(), city: optionalText(50), productId: optionalText(12) }),
  franchise: z.object({
    ...base,
    franchiseName: z.string().trim().min(2, "Which franchise would you like to open?").max(200),
    city: z.string().trim().min(2, "Which city is the outlet in?").max(50),
    state: z.string().trim().min(2, "Which state is the outlet in?").max(50),
    pincode: z.string().trim().regex(/^[1-9][0-9]{5}$/, "Enter a 6-digit pincode."),
  }),
  pro: z.object({
    ...base,
    typeKey: z.string().trim().min(2, "Choose what kind of professional you are.").max(30),
    businessName: optionalText(160),
    registrationNo: optionalText(80),
    city: z.string().trim().min(2, "Which city do you work from?").max(80),
    state: z.string().trim().min(2, "Which state do you work from?").max(80),
  }),
} satisfies Record<PublicRole, z.ZodType>;

/** Sign-up for every account type; the row goes into that type's legacy table. */
export async function signupAction(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const role = parseRole(field(fd, "as"));
  const raw: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string" && !k.startsWith("$") && k !== "password") raw[k] = v.trim();
  const fields = { ...raw, email: (raw.email ?? "").toLowerCase(), as: role };

  if (!await allowShared(`signup:${await clientIp()}`, 8, 60 * MINUTE)) return { error: "Too many sign-ups from this network. Please try again later.", fields };

  if (role === "customer" && !(raw.mobile ?? "").trim() && (await getAuthOptions()).mobile === "required") return { error: "Enter your mobile number.", fields };
  const parsed = schemas[role].safeParse({ ...fields, password: field(fd, "password") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, fields };
  const d = parsed.data as z.infer<(typeof schemas)["franchise"]> & Record<string, unknown>;
  const email = d.email.toLowerCase();
  const weak = await checkPassword(d.password, { email, name: d.name });
  if (weak) return { error: weak, fields };

  if (await findByEmail(role, email)) {
    return { error: `There's already a ${inSentence(userType(role).label)} account with this email. Sign in instead.`, fields };
  }

  // One program at a time: someone who is already in another program switches from /programs instead of signing up again.
  // Professional partners are not a program (they sell their services, not a membership), so they are exempt.
  if (role === "pro" && !(await flag("pro_network", true))) return { error: "Professional partner sign-up is closed right now. Talk to us at /support.", fields };
  const current = role === "pro" ? null : await activeProgramFor(email, d.mobile);
  if (current && current.role !== role) {
    return { error: `${alreadyRegistered(current.role)} To join this program instead, sign in and use Switch program (/programs).`, fields };
  }

  let id: number;
  let joinOrderId: number | null = null;
  try {
    switch (role) {
      case "customer": {
        const [firstname = d.name, ...rest] = d.name.split(/\s+/);
        id = await createCustomer({ firstname, lastname: rest.join(" "), email, contact: d.mobile, password: d.password });
        break;
      }
      case "entrepreneur":
        id = await createEntrepreneur({ name: d.name, email, mobile: d.mobile, password: d.password, businessName: (d.businessName as string) ?? null });
        break;
      case "vendor":
        id = await createVendor({ name: d.name, email, mobile: d.mobile, password: d.password, shopName: d.shopName as string, shopTypeId: (d.shopTypeId as number) ?? null });
        break;
      case "retailer":
        id = await createRetailer({
          name: d.name,
          email,
          mobile: d.mobile,
          password: d.password,
          companyName: (d.companyName as string) ?? null,
          businessType: (d.businessType as (typeof RETAIL_BUSINESS_TYPES)[number]) ?? null,
          city: (d.city as string) ?? null,
        });
        break;
      case "network": {
        const code = d.sponsor as string | undefined;
        // A referral (sponsor) ID is required once the network has members; only the very first member can join without one.
        if (!code && (await networkHasMembers())) return { error: "Enter the referral ID of the person who invited you — every member joins through a sponsor.", fields };
        const sponsor = code ? await findSponsor(code) : null;
        if (code && !sponsor) return { error: "We couldn't find that sponsor ID. Check it with the person who invited you.", fields };
        // Joining product (share link / chooser): required once there are products to join with and someone invited you.
        const joinProducts = await listJoinProducts();
        const wanted = d.productId ? Number(d.productId) : null;
        if (wanted && !joinProducts.some((p) => p.id === wanted)) return { error: "That product isn't available any more — choose another.", fields };
        if (sponsor && joinProducts.length && !wanted) return { error: "Choose the product you want to join with.", fields };
        id = await createNetworkMember({ name: d.name, email, mobile: d.mobile, password: d.password, sponsorCode: sponsor?.user_id ?? null, position: d.position as "left" | "right" | undefined, city: (d.city as string) ?? null });
        if (wanted) {
          const o = await createJoinOrder(id, wanted); // paid after sign-up; binary, direct and spill are worked out when payment is confirmed
          if (o.ok) joinOrderId = o.orderId;
        }
        break;
      }
      case "franchise":
        id = await createFranchise({ name: d.name, email, mobile: d.mobile, password: d.password, franchiseName: d.franchiseName, city: d.city, state: d.state, pincode: d.pincode });
        break;
      case "pro":
        id = await createPro({ name: d.name, email, mobile: d.mobile, password: d.password, typeKey: d.typeKey as string, businessName: (d.businessName as string) ?? null, registrationNo: (d.registrationNo as string) ?? null, city: d.city as string, state: d.state as string });
        break;
    }
  } catch (err) {
    if (err instanceof Error && err.message === "NO_PRO_TYPE") return { error: "Partner sign-up opens as soon as our team adds professional categories. Talk to us at /support.", fields };
    if (err instanceof Error && err.message === "NO_SHOP_TYPE") {
      return { error: "B2B seller sign-up opens as soon as our team adds seller categories. Talk to us at /support and we'll set you up today.", fields };
    }
    if ((err as { code?: string }).code === "ER_DUP_ENTRY") return { error: "That email or mobile is already registered. Sign in instead.", fields };
    throw err;
  }

  await createSession({ uid: id, role, name: d.name, email });
  if (joinOrderId) redirect(`/network/orders/${joinOrderId}?placed=1`); // straight to paying for the joining product
  redirect(safeNext(field(fd, "next"), homeFor(role)));
}

export async function logoutAction() {
  await destroySession();
  redirect("/");
}

/* ── Forgot / reset password ─────────────────────────────────────────────────────────── */

const RESET_SENT = "If an account exists for that email, a reset link is on its way. It works for one hour.";

export async function forgotPasswordAction(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const role = parseRole(field(fd, "as"));
  const email = field(fd, "email").toLowerCase();
  const fields = { email, as: role };
  if (!z.email().safeParse(email).success) return { error: "Enter the email you signed up with.", fields };
  const ip = await clientIp();
  if (!await allowShared(`forgot:${ip}`, 6, 60 * MINUTE) || !await allowShared(`forgot:${email}`, 3, 60 * MINUTE)) return { ok: true, message: RESET_SENT, fields };

  const a = await findByEmail(role, email);
  if (a && a.active) {
    const token = randomBytes(32).toString("base64url");
    await exec(
      "INSERT INTO sky_password_resets (role, user_id, token_hash, expires_at, request_ip) VALUES (?, ?, ?, NOW() + INTERVAL 1 HOUR, ?)",
      [role, a.id, sha256(token), ip],
    );
    const link = `${env.appUrl}/reset?token=${token}`;
    await sendMail({
      to: email,
      subject: "Reset your Sky Brand password",
      text: `Hi ${a.name || "there"},\n\nSomeone (hopefully you) asked to reset the password for your ${userType(role).label} account.\nChoose a new one here — the link works for one hour:\n\n${link}\n\nIf this wasn't you, ignore this email. Your password stays the same.\n\n— Sky Brand`,
    });
  }
  return { ok: true, message: RESET_SENT, fields };
}

export async function resetPasswordAction(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const token = field(fd, "token");
  const password = field(fd, "password");
  if (password !== field(fd, "confirm")) return { error: "The two passwords don't match." };
  if (!await allowShared(`reset:${await clientIp()}`, 10, 10 * MINUTE)) return { error: "Too many attempts. Try again in a few minutes." };

  const row = await findResetToken(token);
  if (!row) return { error: "This reset link has expired or was already used. Ask for a new one." };
  const role = parseRole(row.role);
  const who = await getAccount(role, row.user_id);
  const weak = await checkPassword(password, { email: who?.email, name: who?.name });
  if (weak) return { error: weak };
  // use the link up first (atomic), so two tabs can't both set a password with it
  const used = await exec("UPDATE sky_password_resets SET used_at = NOW() WHERE id = ? AND used_at IS NULL", [row.id]);
  if (!used.affectedRows) return { error: "This reset link has expired or was already used. Ask for a new one." };
  await setPassword(role, row.user_id, await hashPassword(password));
  await exec("UPDATE sky_password_resets SET used_at = NOW() WHERE role = ? AND user_id = ? AND used_at IS NULL", [role, row.user_id]);
  await revokeSessionsFor(role, row.user_id, { reason: "Password reset", keepNewest: true }); // anyone already signed in with the old password is signed out

  const a = await getAccount(role, row.user_id);
  if (!a || !a.active) redirect(`/login?as=${role}&reset=1`);
  await signIn(role, a);
  redirect(homeFor(role));
}

/* ── Staff ────────────────────────────────────────────────────────────────────────────── */

/** Sky Brand staff login. The `users` table is the staff table; old PHP rows have odd user_type spellings, a 0/1 or text status and md5 passwords —
 *  src/features/admin/staff/legacy.ts + login.ts know all of that, so this action only does the session. */
export async function adminLoginAction(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const login = field(fd, "email").toLowerCase();
  const password = field(fd, "password");
  const code = field(fd, "code");
  if (!login || !password) return { error: "Enter your email and password.", fields: { email: login } };
  if (login.length > 190 || password.length > 200) return { error: "Those staff credentials are not valid.", fields: { email: login.slice(0, 190) } };
  if (!await allowShared(`admin-login:${await clientIp()}`, 15, 10 * MINUTE)) return { error: "Too many attempts. Try again in a few minutes.", fields: { email: login } };
  const { ip, ua } = await requestMeta();
  const r = await authenticateStaff(login, password, code, ip);
  if (!r.ok) {
    if (r.reason !== "code_required") await recordStaffLogin(r.uid, login, false, r.reason);
    return { error: r.needCode && r.reason === "code_required" ? undefined : r.message, fields: { email: login, ...(r.needCode ? { needCode: "1" } : {}) } };
  }
  if (r.needsRehash) await exec("UPDATE users SET password = ? WHERE id = ?", [await hashPassword(password), r.user.id]);
  await exec("UPDATE users SET last_login = NOW() WHERE id = ?", [r.user.id]);
  await recordStaffLogin(r.user.id, login, true, "ok");
  await noteStaffDevice(r.user, ip, ua);
  await createSession({ uid: r.user.id, role: "admin", name: r.user.name, email: r.user.email });
  const next = safeNext(field(fd, "next"), "/admin");
  redirect(next === "/admin" || next.startsWith("/admin/") ? next : "/admin");
}

/** "Log out everywhere": every sign-in of this staff account (this browser too) stops working. */
export async function signOutEverywhereAction() {
  const s = await getSession();
  if (s?.role === "admin") {
    await revokeSessionsFor("admin", s.uid, { by: s.uid, reason: "Signed out everywhere by the person" });
    await auditAs({ id: s.uid, name: s.name, email: s.email }, { action: "staff.logout_everywhere", module: "staff", targetType: "staff", targetId: s.uid, detail: "Signed out of every browser and device" });
  }
  await destroySession();
  redirect("/");
}
