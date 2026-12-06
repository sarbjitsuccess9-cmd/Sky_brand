"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { postMessage } from "./service";

type Res = { ok: boolean; error?: string; message?: string };
const done = (message: string): Res => {
  revalidatePath("/admin/messages-audit");
  return { ok: true, message };
};

/** Staff join a thread and write to both sides. Shown to them as "Sky team". */
export async function staffReplyAction(threadId: number, body: string): Promise<Res> {
  const s = await requireRole("admin");
  const v = z.object({ id: z.coerce.number().int().positive(), body: z.string().trim().min(1, "Write something.").max(2000) }).safeParse({ id: threadId, body });
  if (!v.success) return { ok: false, error: v.error.issues[0]?.message };
  const r = await postMessage({ threadId: v.data.id, sender: { role: "admin", id: s.uid }, body: v.data.body });
  return r.ok ? done("Sent as Sky team.") : { ok: false, error: r.error };
}

export async function setThreadStatusAction(threadId: number, status: "open" | "closed"): Promise<Res> {
  await requireRole("admin");
  if (!["open", "closed"].includes(status)) return { ok: false, error: "Bad status." };
  await exec("UPDATE biz_threads SET status = ? WHERE id = ?", [status, Number(threadId)]);
  return done(status === "closed" ? "Conversation closed." : "Conversation reopened.");
}

export async function resolveReportAction(reportId: number, status: "reviewed" | "dismissed"): Promise<Res> {
  await requireRole("admin");
  if (!["reviewed", "dismissed"].includes(status)) return { ok: false, error: "Bad status." };
  await exec("UPDATE biz_reports SET status = ? WHERE id = ?", [status, Number(reportId)]);
  return done("Report updated.");
}

export async function removeBlockAction(blockId: number): Promise<Res> {
  await requireRole("admin");
  await exec("DELETE FROM biz_blocks WHERE id = ?", [Number(blockId)]);
  return done("Block removed.");
}
