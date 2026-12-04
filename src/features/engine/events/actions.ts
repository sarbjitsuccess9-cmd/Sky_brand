"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { engineUid, fail, ok, type ActionResult } from "../shared/context";

export async function toggleRsvpAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const id = Number(fd.get("event_id"));
  const ev = await one<{ title: string }>("SELECT title FROM sky_events WHERE id = ? AND status = 1", [id]);
  if (!ev) return fail("This event isn't available any more.");
  const r = await exec("DELETE FROM sky_event_attendees WHERE event_id = ? AND user_role = 'entrepreneur' AND user_id = ?", [id, uid]);
  if (!r.affectedRows) await exec("INSERT IGNORE INTO sky_event_attendees (event_id, user_role, user_id) VALUES (?, 'entrepreneur', ?)", [id, uid]);
  revalidatePath("/engine/events");
  return ok(r.affectedRows ? "You've left the guest list" : `You're in — we'll remind you before "${ev.title}"`);
}
