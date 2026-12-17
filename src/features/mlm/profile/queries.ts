import "server-only";
import { exec, one, query } from "@/lib/db";
import { env } from "@/lib/env";
import { verifyPassword } from "@/lib/password";
import { allowShared } from "@/lib/rateLimit";
import { decryptSensitive, maskAadhaar, maskPan as maskPanFull } from "@/features/funding/crypto";
import { NOTIFY_DEFAULTS, DEFAULT_CARD, cardDesignSchema, type CardDesign, type NotifyKey } from "./schemas";

export type MemberProfile = {
  id: number;
  code: string;
  name: string; // legal name (sign-in)
  displayName: string; // what the network sees
  headline: string;
  bio: string;
  avatar: string | null;
  banner: string | null;
  email: string | null;
  mobile: string;
  whatsapp: string;
  altMobile: string;
  socials: Record<"instagram" | "youtube" | "facebook" | "linkedin" | "x" | "website", string>;
  dob: string;
  signature: string | null;
  address: { line1: string; line2: string; city: string; state: string; pincode: string };
  payout: { upi: string; holder: string; bankName: string; accountMasked: string; hasAccount: boolean; ifsc: string; branch: string; nomineeName: string; nomineeRelation: string };
  kyc: { verified: boolean; pan: string; aadhaar: string; hasBank: boolean; hasPan: boolean; hasAadhaar: boolean };
  language: string;
  theme: string;
  privacy: { showPhoto: boolean; showName: boolean; showCity: boolean; showPhone: boolean; tree: string; profile: string; tag: string; showEmail: boolean; allowFollow: boolean };
  notify: Record<NotifyKey, boolean>;
  card: CardDesign;
  joinedAt: string;
  sponsor: { code: string; name: string } | null;
  rank: string;
};

type Legacy = Record<string, string | number | null>;

const s = (v: unknown) => (v == null ? "" : String(v));
const tail = (v: string, n: number) => (v.length > n ? `${"•".repeat(Math.min(8, v.length - n))}${v.slice(-n)}` : v ? "•".repeat(v.length) : "");

function json<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string" || !raw) return fallback;
  try {
    return { ...fallback, ...(JSON.parse(raw) as object) } as T;
  } catch {
    return fallback;
  }
}

export async function getMemberProfile(memberId: number): Promise<MemberProfile | null> {
  const m = await one<Legacy>("SELECT * FROM m_vendor_list WHERE id = ? LIMIT 1", [memberId]);
  if (!m) return null;
  const p = await one<Record<string, string | number | null>>("SELECT * FROM mlm_member_profiles WHERE member_id = ? LIMIT 1", [memberId]);
  const sp = m.sponsor_id ? await one<{ user_id: string; name: string }>("SELECT user_id, name FROM m_vendor_list WHERE user_id = ? LIMIT 1", [m.sponsor_id]) : null;
  const socials = json(p?.socials, { instagram: "", youtube: "", facebook: "", linkedin: "", x: "", website: "" });
  const acct = s(m.bank_account_number);
  const parsedCard = cardDesignSchema.safeParse(json(p?.card_design, DEFAULT_CARD));
  return {
    id: memberId,
    code: s(m.user_id),
    name: s(m.name),
    displayName: s(p?.display_name) || s(m.name),
    headline: s(p?.headline),
    bio: s(p?.bio),
    avatar: s(p?.avatar_url) || s(m.profile_image) || null,
    banner: s(p?.banner_url) || s(m.banner_image) || null,
    email: m.email ? s(m.email) : null,
    mobile: s(m.mobile),
    whatsapp: s(p?.whatsapp),
    altMobile: s(p?.alt_mobile),
    socials,
    dob: s(p?.dob).slice(0, 10),
    signature: s(p?.signature_url) || null,
    address: { line1: s(m.address_line1), line2: s(m.address_line2), city: s(m.city), state: s(m.state), pincode: s(m.pincode) },
    payout: {
      upi: s(m.upi_id),
      holder: s(m.bank_account_holder_name),
      bankName: s(m.bank_name),
      accountMasked: tail(acct, 4),
      hasAccount: Boolean(acct),
      ifsc: s(m.bank_ifsc_code),
      branch: s(m.bank_branch),
      nomineeName: s(m.nominee_name),
      nomineeRelation: s(m.nominee_relation),
    },
    kyc: {
      verified: Boolean(m.is_kyc_verified),
      // masked only: our encrypted copy first, else whatever the legacy PHP columns hold
      pan: p?.pan_last4 ? maskPanFull(`XXXXXX${p.pan_last4}`) : s(m.pan_number) ? maskPanFull(s(m.pan_number)) : "",
      aadhaar: p?.aadhaar_last4 ? maskAadhaar(s(p.aadhaar_last4)) : s(m.aadhaar_number) ? maskAadhaar(s(m.aadhaar_number)) : "",
      hasPan: Boolean(p?.pan_enc || m.pan_number),
      hasAadhaar: Boolean(p?.aadhaar_enc || m.aadhaar_number),
      hasBank: Boolean(acct || m.upi_id),
    },
    language: s(p?.language) || "en",
    theme: s(p?.theme) || "dark",
    privacy: {
      showPhoto: p ? Boolean(p.show_photo) : true,
      showName: p ? Boolean(p.show_name) : true,
      showCity: p ? Boolean(p.show_city) : true,
      showPhone: p ? Boolean(p.show_phone) : false,
      tree: s(p?.tree_visibility) || "downline",
      profile: s(p?.profile_visibility) || "everyone",
      tag: s(p?.tag_permission) || "group",
      showEmail: p ? Boolean(p.show_email) : false,
      allowFollow: p ? Boolean(p.allow_follow) : true,
    },
    notify: json<Record<NotifyKey, boolean>>(p?.notify_json, NOTIFY_DEFAULTS),
    card: parsedCard.success ? parsedCard.data : DEFAULT_CARD,
    joinedAt: s(m.registration_date),
    sponsor: sp ? { code: sp.user_id, name: sp.name } : null,
    rank: s(m.rank_name) || "Member",
  };
}

/** What the member panel header shows (name + picture). One tiny query, safe to call from the layout. */
export async function getHeaderInfo(memberId: number) {
  const r = await one<{ display_name: string | null; avatar_url: string | null; profile_image: string | null }>(
    `SELECT p.display_name, p.avatar_url, m.profile_image FROM m_vendor_list m LEFT JOIN mlm_member_profiles p ON p.member_id = m.id WHERE m.id = ?`,
    [memberId],
  );
  return { displayName: r?.display_name || null, avatar: r?.avatar_url || r?.profile_image || null };
}

/** INSERT … ON DUPLICATE KEY UPDATE for the profile row. `cols` are trusted column names from our own code. */
export async function saveProfileCols(memberId: number, cols: Record<string, string | number | null>) {
  const names = Object.keys(cols);
  await exec(
    `INSERT INTO mlm_member_profiles (member_id, ${names.join(", ")}) VALUES (?, ${names.map(() => "?").join(", ")})
     ON DUPLICATE KEY UPDATE ${names.map((n) => `${n} = VALUES(${n})`).join(", ")}`,
    [memberId, ...names.map((n) => cols[n])],
  );
}

export const referralLink = (code: string) => `${env.appUrl}/signup?as=network&sponsor=${encodeURIComponent(code)}`;

/** Checks the signed-in member's CURRENT password (the "Verify your password" step). Rate-limited. */
export async function checkCurrentPassword(memberId: number, password: string): Promise<"ok" | "wrong" | "limited" | "none"> {
  if (!await allowShared(`mlm-pw:${memberId}`, 30, 10 * 60_000)) return "limited";
  const r = await one<{ password: string | null }>("SELECT password FROM m_vendor_list WHERE id = ?", [memberId]);
  if (!r?.password || !password) return "none";
  return (await verifyPassword(password, r.password)).ok ? "ok" : "wrong"; // verifyPassword returns { ok, needsRehash }
}

/** Full Aadhaar / PAN for the "reveal" button. Server-side only, after a password check; never logged. */
export async function revealBiometrics(memberId: number): Promise<{ aadhaar: string; pan: string }> {
  const p = await one<{ aadhaar_enc: string | null; pan_enc: string | null }>("SELECT aadhaar_enc, pan_enc FROM mlm_member_profiles WHERE member_id = ?", [memberId]);
  const m = await one<{ aadhaar_number: string | null; pan_number: string | null }>("SELECT aadhaar_number, pan_number FROM m_vendor_list WHERE id = ?", [memberId]);
  const dec = (e: string | null | undefined, legacy: string | null | undefined) => {
    try {
      return e ? decryptSensitive(e) : (legacy ?? "");
    } catch {
      return "";
    }
  };
  const a = dec(p?.aadhaar_enc, m?.aadhaar_number);
  return { aadhaar: a ? `${a.slice(0, 4)} ${a.slice(4, 8)} ${a.slice(8)}` : "", pan: dec(p?.pan_enc, m?.pan_number) };
}

export type MyRequest = { id: number; kind: "transfer" | "delete"; status: string; staffNote: string | null; purgeAfter: string | null; createdAt: string };
export async function listMyRequests(memberId: number): Promise<MyRequest[]> {
  const rows = await query<{ id: number; kind: "transfer" | "delete"; status: string; staff_note: string | null; purge_after: string | null; created_at: string }>(
    "SELECT id, kind, status, staff_note, purge_after, created_at FROM mlm_member_requests WHERE member_id = ? ORDER BY id DESC LIMIT 10",
    [memberId],
  );
  return rows.map((r) => ({ id: r.id, kind: r.kind, status: r.status, staffNote: r.staff_note, purgeAfter: r.purge_after, createdAt: r.created_at }));
}
