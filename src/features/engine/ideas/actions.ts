"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exec, one } from "@/lib/db";
import { field } from "@/lib/utils";
import { engineUid, fail, ok, type ActionResult } from "../shared/context";
import { STAGES, type Stage } from "./queries";

const isStage = (v: string): v is Stage => STAGES.some((s) => s.value === v);

export async function saveIdeaAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const id = Number(field(fd, "id")) || 0;
  const title = field(fd, "title").slice(0, 160);
  if (!title) return fail("Give your idea a short name.");
  const stage = isStage(field(fd, "stage")) ? (field(fd, "stage") as Stage) : "idea";
  const score = Math.max(0, Math.min(100, Math.round(Number(field(fd, "score")) || 0)));
  const vals = [title, field(fd, "description") || null, field(fd, "market").slice(0, 120) || null, stage, score];
  if (id) {
    const r = await exec("UPDATE eb_ideas SET title = ?, description = ?, market = ?, stage = ?, score = ? WHERE id = ? AND user_id = ?", [...vals, id, uid]);
    if (!r.affectedRows) return fail("That idea isn't on your board.");
  } else {
    const max = await one<{ m: number }>("SELECT COALESCE(MAX(sort_order), 0) AS m FROM eb_ideas WHERE user_id = ? AND stage = ?", [uid, stage]);
    await exec("INSERT INTO eb_ideas (user_id, title, description, market, stage, score, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)", [uid, ...vals, Number(max?.m ?? 0) + 1]);
  }
  revalidatePath("/engine/ideas");
  return ok(id ? "Idea updated" : "Idea added to your board");
}

/** Called when a card is dropped into another column. */
export async function moveIdeaAction(id: number, stage: string): Promise<ActionResult> {
  const uid = await engineUid();
  if (!isStage(stage)) return fail("Unknown stage.");
  const max = await one<{ m: number }>("SELECT COALESCE(MAX(sort_order), 0) AS m FROM eb_ideas WHERE user_id = ? AND stage = ?", [uid, stage]);
  const r = await exec("UPDATE eb_ideas SET stage = ?, sort_order = ? WHERE id = ? AND user_id = ?", [stage, Number(max?.m ?? 0) + 1, id, uid]);
  if (!r.affectedRows) return fail("That idea isn't on your board.");
  revalidatePath("/engine/ideas");
  return ok(`Moved to ${STAGES.find((s) => s.value === stage)!.label}`);
}

export async function deleteIdeaAction(fd: FormData) {
  const uid = await engineUid();
  await exec("DELETE FROM eb_ideas WHERE id = ? AND user_id = ?", [Number(field(fd, "id")), uid]);
  revalidatePath("/engine/ideas");
}

/** Turn an idea into a product draft: move it to Building and open the product form pre-filled. */
export async function promoteIdeaAction(fd: FormData) {
  const uid = await engineUid();
  const idea = await one<{ id: number; title: string; description: string | null }>("SELECT id, title, description FROM eb_ideas WHERE id = ? AND user_id = ?", [Number(field(fd, "id")), uid]);
  if (!idea) return;
  await exec("UPDATE eb_ideas SET stage = 'building' WHERE id = ? AND user_id = ?", [idea.id, uid]);
  revalidatePath("/engine/ideas");
  redirect(`/engine/products/new?${new URLSearchParams({ name: idea.title, desc: idea.description ?? "", draft: "1" })}`);
}

/** "Back this idea": a +1 you give your own idea each time you still believe in it. */
export async function voteIdeaAction(id: number): Promise<ActionResult> {
  const uid = await engineUid();
  const r = await exec("UPDATE eb_ideas SET votes = votes + 1 WHERE id = ? AND user_id = ?", [Number(id), uid]);
  if (!r.affectedRows) return fail("That idea isn't on your board.");
  revalidatePath("/engine/ideas");
  return ok("Backed. Keep that belief going");
}
