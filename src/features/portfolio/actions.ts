"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { slugify } from "@/lib/format";
import { saveUpload, UploadError } from "@/lib/storage";
import { allowShared, clientIp } from "@/lib/rateLimit";
import { notify } from "@/features/notifications/notify";
import { engineUid, fail, ok, type ActionResult } from "@/features/engine/shared/context";
import { cleanPortfolio } from "./types";

const RESERVED = new Set(["resume", "new", "edit", "admin", "api", "me"]);

export async function savePortfolioAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  let raw: unknown; try { raw = JSON.parse(String(fd.get("data") ?? "{}")); } catch { return fail("Couldn't read the form. Please reload and try again."); }
  const data = cleanPortfolio(raw);
  if (data.name.length < 2) return fail("Add your name (or your studio's name).");
  try {
    const photo = fd.get("photo_file");
    if (photo instanceof File && photo.size > 0) data.photo = (await saveUpload(photo, `portfolio/${uid}`)) ?? data.photo;
    for (let i = 0; i < data.projects.length; i++) {
      const f = fd.get(`proj_img_${i}`);
      if (f instanceof File && f.size > 0) data.projects[i]!.image = (await saveUpload(f, `portfolio/${uid}`)) ?? data.projects[i]!.image;
    }
  } catch (e) { return fail(e instanceof UploadError ? e.message : "A photo couldn't be uploaded."); }
  const kind = fd.get("kind") === "company" ? "company" : "person";
  const publish = fd.get("publish") ? 1 : 0;
  const existing = await one<{ slug: string }>("SELECT slug FROM sky_portfolios WHERE eb_vendor_id = ?", [uid]);
  let slug = existing?.slug ?? "";
  if (!slug) {
    const root = slugify(data.name).slice(0, 60) || "me";
    for (let i = 0; i < 25 && !slug; i++) {
      const c = i ? `${root}-${i + 1}` : root;
      if (!RESERVED.has(c) && !(await one("SELECT id FROM sky_portfolios WHERE slug = ?", [c]))) slug = c;
    }
    if (!slug) slug = `${root}-${Date.now().toString(36)}`;
  }
  await exec(
    `INSERT INTO sky_portfolios (eb_vendor_id, slug, kind, data, is_published) VALUES (?,?,?,?,?)
     ON DUPLICATE KEY UPDATE kind = VALUES(kind), data = VALUES(data), is_published = VALUES(is_published)`,
    [uid, slug, kind, JSON.stringify(data), publish]);
  revalidatePath(`/p/${slug}`); revalidatePath(`/p/${slug}/resume`); revalidatePath("/engine/portfolio");
  return ok(publish ? "Saved and live." : "Saved. Switch on “Publish” to make it public.", undefined);
}

/** A visitor writes to the owner from the portfolio page. Stored with the other store enquiries, so it shows in Engine → Enquiries. */
export async function portfolioMessageAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  if (String(fd.get("website") ?? "")) return ok("Thanks!"); // honeypot
  const ip = await clientIp();
  if (!(await allowShared(`pfmsg:${ip}`, 6, 60 * 60 * 1000))) return fail("Too many messages from this network. Please try again later.");
  const row = await one<{ eb_vendor_id: number; website_id: number | null }>(
    `SELECT p.eb_vendor_id, (SELECT w.id FROM user_websites w WHERE w.user_id = p.eb_vendor_id ORDER BY w.id LIMIT 1) AS website_id
       FROM sky_portfolios p WHERE p.slug = ? AND p.is_published = 1`, [String(fd.get("slug") ?? "").slice(0, 80)]);
  if (!row || !row.website_id) return fail("This page isn't taking messages right now.");
  const name = String(fd.get("name") ?? "").replace(/[<>]/g, "").trim().slice(0, 120);
  const contact = String(fd.get("contact") ?? "").replace(/[<>]/g, "").trim().slice(0, 150);
  const message = String(fd.get("message") ?? "").replace(/[<>]/g, "").trim().slice(0, 1500);
  if (name.length < 2) return fail("Please enter your name.");
  if (!contact || (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact) && contact.replace(/\D/g, "").length < 8)) return fail("Add an email or a phone number so they can reply.");
  if (message.length < 5) return fail("Write a short message.");
  const isMail = contact.includes("@");
  await exec("INSERT INTO sky_store_enquiries (website_id, owner_id, kind, name, phone, email, message, ip) VALUES (?,?,?,?,?,?,?,?)",
    [row.website_id, row.eb_vendor_id, "general", name, isMail ? null : contact.slice(0, 20), isMail ? contact : null, `[Portfolio] ${message}`, ip]);
  void notify({ to: { role: "entrepreneur", id: row.eb_vendor_id }, topic: "leads", kind: "enquiry", title: `New message on your portfolio from ${name}`, body: message.slice(0, 140), link: "/engine/enquiries" });
  return ok("Sent. They'll reply on the contact you gave.");
}
