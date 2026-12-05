import "server-only";
import { exec, one } from "@/lib/db";
import { env } from "@/lib/env";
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
  socials: Record<"instagram" | "youtube" | "facebook" | "linkedin" | "website", string>;
  address: { line1: string; line2: string; city: string; state: string; pincode: string };
  payout: { upi: string; holder: string; bankName: string; accountMasked: string; hasAccount: boolean; ifsc: string; branch: string; nomineeName: string; nomineeRelation: string };
  kyc: { verified: boolean; pan: string; aadhaar: string; hasBank: boolean };
  language: string;
  theme: string;
  privacy: { showPhoto: boolean; showName: boolean; showCity: boolean; showPhone: boolean; tree: string };
  notify: Record<NotifyKey, boolean>;
  card: CardDesign;
  joinedAt: string;
  sponsor: { code: string; name: string } | null;
  rank: string;
};

type Legacy = Record<string, string | number | null>;

const s = (v: unknown) => (v == null ? "" : String(v));
const tail = (v: string, n: number) => (v.length > n ? `${"•".repeat(Math.min(8, v.length - n))}${v.slice(-n)}` : v ? "•".repeat(v.length) : "");
const maskPan = (v: string) => (v.length === 10 ? `${v.slice(0, 2)}••••••${v.slice(-2)}` : tail(v, 2));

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
  const socials = json(p?.socials, { instagram: "", youtube: "", facebook: "", linkedin: "", website: "" });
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
    kyc: { verified: Boolean(m.is_kyc_verified), pan: maskPan(s(m.pan_number)), aadhaar: tail(s(m.aadhaar_number), 4), hasBank: Boolean(acct || m.upi_id) },
    language: s(p?.language) || "en",
    theme: s(p?.theme) || "dark",
    privacy: {
      showPhoto: p ? Boolean(p.show_photo) : true,
      showName: p ? Boolean(p.show_name) : true,
      showCity: p ? Boolean(p.show_city) : true,
      showPhone: p ? Boolean(p.show_phone) : false,
      tree: s(p?.tree_visibility) || "downline",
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
