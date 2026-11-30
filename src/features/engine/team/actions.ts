"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { field } from "@/lib/utils";
import { engineUid, fail, ok, type ActionResult } from "../shared/context";

/** Give the entrepreneur the active advisor with the fewest clients. */
export async function assignAdvisorAction() {
  const uid = await engineUid();
  const has = await one("SELECT id FROM user_advisors WHERE user_id = ?", [uid]);
  if (!has) {
    const a = await one<{ id: number }>(
      `SELECT a.id FROM operations_advisors a LEFT JOIN user_advisors ua ON ua.advisor_id = a.id
       WHERE a.is_active = 1 GROUP BY a.id HAVING COUNT(ua.id) < MAX(a.max_clients) OR MAX(a.max_clients) IS NULL ORDER BY COUNT(ua.id), a.id LIMIT 1`,
    );
    if (a) {
      await exec("INSERT INTO user_advisors (user_id, advisor_id, is_primary) VALUES (?, ?, 1)", [uid, a.id]);
      await exec("INSERT INTO eb_messages (user_id, sender, body) VALUES (?, 'team', ?)", [uid, "Hi! I'm your Sky advisor. Tell me what you're building and I'll help you with documents, your storefront and your first customers."]);
    }
  }
  revalidatePath("/engine", "layout");
}

export async function bookMeetingAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const mode = ["call", "video", "chat"].includes(field(fd, "mode")) ? field(fd, "mode") : "call";
  const topic = field(fd, "topic").slice(0, 200);
  const when = field(fd, "scheduled_at");
  if (!topic) return fail("Tell us what you'd like to talk about.");
  // datetime-local has no zone; the team works in IST, so read the picked wall-clock time as IST.
  const at = new Date(`${when.slice(0, 16)}:00+05:30`);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(when) || Number.isNaN(at.getTime())) return fail("Pick a date and time.");
  if (at.getTime() < Date.now() + 30 * 60_000) return fail("Pick a time at least 30 minutes from now.");
  const hour = Number(when.slice(11, 13));
  if (hour < 9 || hour >= 21) return fail("Our team is available 9 AM – 9 PM. Pick a time in that window.");
  const adv = await one<{ advisor_id: number }>("SELECT advisor_id FROM user_advisors WHERE user_id = ? ORDER BY is_primary DESC LIMIT 1", [uid]);
  await exec("INSERT INTO eb_meetings (user_id, advisor_id, mode, topic, notes, scheduled_at, status) VALUES (?, ?, ?, ?, ?, ?, 'requested')", [
    uid,
    adv?.advisor_id ?? null,
    mode,
    topic,
    field(fd, "notes").slice(0, 1000) || null,
    when.replace("T", " ").slice(0, 16) + ":00",
  ]);
  revalidatePath("/engine", "layout");
  return ok("Booked — your advisor will confirm shortly");
}

export async function cancelMeetingAction(fd: FormData) {
  const uid = await engineUid();
  await exec("UPDATE eb_meetings SET status = 'cancelled' WHERE id = ? AND user_id = ? AND status IN ('requested','confirmed')", [Number(field(fd, "id")), uid]);
  revalidatePath("/engine", "layout");
}

export async function sendMessageAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const body = field(fd, "body").slice(0, 2000);
  if (!body) return fail("Write a message first.");
  await exec("INSERT INTO eb_messages (user_id, sender, body) VALUES (?, 'user', ?)", [uid, body]);
  revalidatePath("/engine/team");
  return { ok: true, at: Date.now() };
}
