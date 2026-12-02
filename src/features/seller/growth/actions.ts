"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import { saveUpload, UploadError } from "@/lib/storage";
import { getSeller } from "../identity";
import { fail, ok, type ActionResult } from "../result";
import { notifySeller } from "../ads/products";
import { currentPeriod } from "./queries";

const done = () => revalidatePath("/seller/growth");

export async function toggleLikeAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const postId = Number(fd.get("post_id"));
  if (!Number.isInteger(postId) || postId <= 0) return fail("Unknown post.");
  const post = await one<{ id: number }>("SELECT id FROM seller_posts WHERE id = ? AND status = 1", [postId]);
  if (!post) return fail("That post was removed.");
  const del = await exec("DELETE FROM seller_post_likes WHERE post_id = ? AND seller_role = ? AND seller_id = ?", [postId, seller.role, seller.id]);
  if (del.affectedRows) {
    await exec("UPDATE seller_posts SET likes = GREATEST(likes - 1, 0) WHERE id = ?", [postId]);
  } else {
    await exec("INSERT IGNORE INTO seller_post_likes (post_id, seller_role, seller_id) VALUES (?, ?, ?)", [postId, seller.role, seller.id]);
    await exec("UPDATE seller_posts SET likes = likes + 1 WHERE id = ?", [postId]);
  }
  done();
  return { ok: true, at: Date.now() };
}

const PostInput = z.object({
  kind: z.enum(["photo", "tip", "win"]),
  title: z.string().trim().min(4, "Give your post a title (4+ characters).").max(200),
  body: z.string().trim().max(2000).default(""),
});

export async function createPostAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const parsed = PostInput.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check your post.");
  let media: string | null = null;
  try {
    media = await saveUpload(fd.get("media") as File | null, `seller/posts/${seller.role}-${seller.id}`);
  } catch (e) {
    return fail(e instanceof UploadError ? e.message : "The photo couldn't be uploaded.");
  }
  if (media?.endsWith(".pdf")) return fail("Posts take photos (JPG, PNG, WebP).");
  if (parsed.data.kind === "photo" && !media) return fail("Add a photo for a photo post.");
  await exec(
    `INSERT INTO seller_posts (author_role, author_id, author_name, author_avatar, kind, title, body, media_path) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [seller.role, seller.id, seller.shop || seller.name, seller.avatar, parsed.data.kind, parsed.data.title, parsed.data.body || null, media],
  );
  done();
  return ok("Posted — other sellers can see it now");
}

export async function deletePostAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const postId = Number(fd.get("post_id"));
  const r = await exec("UPDATE seller_posts SET status = 0 WHERE id = ? AND author_role = ? AND author_id = ?", [postId, seller.role, seller.id]);
  if (!r.affectedRows) return fail("You can only remove your own posts.");
  done();
  return ok("Post removed");
}

export async function rsvpAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const eventId = Number(fd.get("event_id"));
  const ev = await one<{ id: number; title: string; starts_at: string; mode: string }>(
    "SELECT id, title, starts_at, mode FROM sky_events WHERE id = ? AND status = 1 AND COALESCE(ends_at, starts_at) >= NOW()",
    [eventId],
  );
  if (!ev) return fail("This event has already happened.");
  const del = await exec("DELETE FROM sky_event_rsvps WHERE event_id = ? AND seller_role = ? AND seller_id = ?", [ev.id, seller.role, seller.id]);
  if (del.affectedRows) {
    done();
    return ok("RSVP cancelled");
  }
  await exec("INSERT IGNORE INTO sky_event_rsvps (event_id, seller_role, seller_id) VALUES (?, ?, ?)", [ev.id, seller.role, seller.id]);
  await notifySeller(
    seller,
    "event",
    `You're going: ${ev.title}`,
    `${new Date(ev.starts_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} · ${ev.mode === "online" ? "We'll send the joining link before it starts." : "See you there — bring samples and cards."}`,
    "/seller/growth#events",
  );
  done();
  return ok("You're on the list");
}

/** Short on leads / ads not working → point the seller to the right tool. */
const NUDGES: Record<string, { title: string; body: string; link: string }> = {
  "Too few": { title: "Short on leads? Try the Lead Finder", body: "Open buyer requirements are waiting for quotes right now.", link: "/seller/leads?tab=finder" },
  "None yet": { title: "Let's get your first leads", body: "Quote on an open requirement or run a small ad — both bring enquiries this week.", link: "/seller/leads?tab=finder" },
  "Not yet": { title: "Make your ads pay", body: "Promote your best seller on category pages with a daily cap — and pause what doesn't convert.", link: "/seller/ads" },
  "Paperwork & GST": { title: "Hand the paperwork to a CA", body: "Request a call and a CA will handle GST and licences for you.", link: "/seller/compliance#ca" },
  "Help with GST": { title: "Hand the paperwork to a CA", body: "Request a call and a CA will handle GST and licences for you.", link: "/seller/compliance#ca" },
  "Better photos": { title: "Open the design studio", body: "Turn any product photo into a clean, branded image in minutes.", link: "/seller/design" },
};

export async function answerPulseAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const qid = Number(fd.get("question_id"));
  const answer = String(fd.get("answer") ?? "").trim();
  const comment = String(fd.get("comment") ?? "").trim().slice(0, 1000);
  const q = await one<{ id: number; options: string }>("SELECT id, options FROM seller_pulse_questions WHERE id = ? AND is_active = 1", [qid]);
  if (!q) return fail("That question is closed.");
  if (!q.options.split("|").map((s) => s.trim()).includes(answer)) return fail("Pick one of the answers.");
  await exec(
    `INSERT INTO seller_pulse_answers (question_id, seller_role, seller_id, period, answer, comment) VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE answer = VALUES(answer), comment = VALUES(comment)`,
    [q.id, seller.role, seller.id, currentPeriod(), answer, comment || null],
  );
  const nudge = NUDGES[answer];
  if (nudge) await notifySeller(seller, "tip", nudge.title, nudge.body, nudge.link);
  done();
  return ok(nudge ? `Thanks — ${nudge.title.toLowerCase()}` : "Thanks for sharing");
}
