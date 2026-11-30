import "server-only";
import { exec, one, query } from "@/lib/db";
import { media } from "@/lib/media";

export type Advisor = { id: number; name: string; email: string; phone: string | null; specialization: string | null; photo: string };
export type Meeting = { id: number; mode: "call" | "video" | "chat"; topic: string; notes: string | null; scheduled_at: string; status: "requested" | "confirmed" | "done" | "cancelled"; advisor: string | null };
export type Message = { id: number; sender: "user" | "team"; body: string; created_at: string; staff: string | null };

// Seeded advisors: 1 Ritika, 2 Aditya, 3 Farhan — matched to the portrait files.
const PHOTOS: Record<number, string> = { 1: media.people.advisor3, 2: media.people.advisor2, 3: media.people.advisor1 };
const FALLBACK = [media.people.advisor3, media.people.advisor2, media.people.advisor1];
export const advisorPhoto = (id: number) => PHOTOS[id] ?? FALLBACK[(id - 1) % FALLBACK.length]!;

export async function myAdvisor(uid: number): Promise<Advisor | null> {
  const a = await one<Omit<Advisor, "photo">>(
    `SELECT a.id, a.name, a.email, a.phone, a.specialization FROM user_advisors ua JOIN operations_advisors a ON a.id = ua.advisor_id
     WHERE ua.user_id = ? AND a.is_active = 1 ORDER BY ua.is_primary DESC, ua.assigned_at LIMIT 1`,
    [uid],
  );
  return a ? { ...a, photo: advisorPhoto(a.id) } : null;
}

export async function listMeetings(uid: number): Promise<Meeting[]> {
  return query<Meeting>(
    `SELECT m.id, m.mode, m.topic, m.notes, m.scheduled_at, m.status, a.name AS advisor
     FROM eb_meetings m LEFT JOIN operations_advisors a ON a.id = m.advisor_id WHERE m.user_id = ? ORDER BY m.scheduled_at DESC`,
    [uid],
  );
}

/** Thread with the Sky team. Opening it marks team messages as read. */
export async function readThread(uid: number): Promise<Message[]> {
  await exec("UPDATE eb_messages SET read_at = NOW() WHERE user_id = ? AND sender = 'team' AND read_at IS NULL", [uid]);
  return query<Message>(
    // eb_messages.staff_id = operations_advisors.id of the advisor who wrote it (NULL = "Sky team").
    `SELECT m.id, m.sender, m.body, m.created_at, a.name AS staff
     FROM eb_messages m LEFT JOIN operations_advisors a ON a.id = m.staff_id WHERE m.user_id = ? ORDER BY m.created_at, m.id`,
    [uid],
  );
}
