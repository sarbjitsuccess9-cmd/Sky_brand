import "server-only";
import { query } from "@/lib/db";
import type { Session } from "@/lib/session";

// Consultancies listed by members themselves (consultants.owner_role/owner_id). Pending until staff approve.
export type MyListing = {
  id: number;
  slug: string;
  name: string;
  title: string;
  type: string;
  specialty: string | null;
  bio: string | null;
  provides: string | null;
  languages: string | null;
  city: string | null;
  years_experience: number;
  phone: string | null;
  email: string | null;
  photo: string | null;
  free_first_session: number;
  listing_status: "approved" | "pending" | "rejected";
  review_note: string | null;
  platforms: { platform: string; price_per_hour: number; details: string | null }[];
};

async function withPlatforms(rows: Omit<MyListing, "platforms">[]): Promise<MyListing[]> {
  if (!rows.length) return [];
  const plats = await query<{ consultant_id: number; platform: string; price_per_hour: number; details: string | null }>(
    `SELECT consultant_id, platform, price_per_hour, details FROM consultant_platforms WHERE consultant_id IN (${rows.map(() => "?").join(",")}) AND is_active = 1`,
    rows.map((r) => r.id),
  );
  return rows.map((r) => ({ ...r, platforms: plats.filter((p) => p.consultant_id === r.id).map((p) => ({ ...p, price_per_hour: Number(p.price_per_hour) })) }));
}

const COLS = `id, slug, name, title, type, specialty, bio, provides, languages, city, years_experience, phone, email, photo,
  free_first_session, listing_status, review_note`;

export async function myListing(s: Pick<Session, "role" | "uid">): Promise<MyListing | null> {
  const rows = await query<Omit<MyListing, "platforms">>(`SELECT ${COLS} FROM consultants WHERE owner_role = ? AND owner_id = ? ORDER BY id DESC LIMIT 1`, [s.role, s.uid]);
  return (await withPlatforms(rows))[0] ?? null;
}

export type PendingListing = MyListing & { owner_role: string; owner_id: number; created_at: string };
export async function pendingListings(): Promise<PendingListing[]> {
  const rows = await query<Omit<PendingListing, "platforms">>(
    `SELECT ${COLS}, owner_role, owner_id, created_at FROM consultants WHERE listing_status = 'pending' ORDER BY created_at LIMIT 100`,
  );
  return (await withPlatforms(rows)) as PendingListing[];
}
