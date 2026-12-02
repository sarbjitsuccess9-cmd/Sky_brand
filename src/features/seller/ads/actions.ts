"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec } from "@/lib/db";
import { saveUpload, UploadError } from "@/lib/storage";
import { getSeller } from "../identity";
import { fail, ok, type ActionResult } from "../result";
import { notifySeller, ownsProduct } from "./products";
import { AD_TYPES, AD_VIDEOS, getCampaign } from "./queries";

const today = () => new Date().toISOString().slice(0, 10);

const CampaignInput = z
  .object({
    name: z.string().trim().min(3, "Give the campaign a name (3+ characters).").max(160),
    type: z.enum(["banner", "slider", "video"]),
    placement: z.enum(["home", "category", "search", "seller_corner"]),
    product_id: z.coerce.number().int().min(0).default(0),
    headline: z.string().trim().max(160).default(""),
    link_url: z
      .string()
      .trim()
      .max(255)
      .refine((v) => v === "" || v.startsWith("/") || /^https:\/\/[^\s]+$/i.test(v), "Links must start with / or https://")
      .default(""),
    video_path: z.string().trim().default(""),
    budget: z.coerce.number().min(100, "The smallest budget is ₹100.").max(10_000_000),
    daily_cap: z.coerce.number().min(50, "Daily cap must be at least ₹50."),
    start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a start date."),
    end_date: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).default(""),
  })
  .refine((v) => v.daily_cap <= v.budget, { message: "The daily cap can't be more than the total budget.", path: ["daily_cap"] })
  .refine((v) => !v.end_date || v.end_date >= v.start_date, { message: "The end date must be after the start date.", path: ["end_date"] })
  .refine((v) => v.start_date >= today() || v.start_date === today(), { message: "Start today or later.", path: ["start_date"] });

export async function createCampaignAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const parsed = CampaignInput.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the campaign details.");
  const v = parsed.data;

  if (v.product_id && !(await ownsProduct(seller, v.product_id))) return fail("Pick one of your own products to promote.");
  if (v.type === "video" && !AD_VIDEOS.some((x) => x.path === v.video_path)) return fail("Choose a clip for your video ad.");

  let image: string | null = null;
  try {
    image = await saveUpload(fd.get("image") as File | null, `seller/ads/${seller.role}-${seller.id}`);
  } catch (e) {
    return fail(e instanceof UploadError ? e.message : "The ad image couldn't be uploaded.");
  }
  if (!image && !v.product_id && v.type !== "video") return fail("Upload an ad image or pick a product to use its photo.");

  const cpc = AD_TYPES.find((t) => t.value === v.type)?.cpc ?? 4;
  const { insertId } = await exec(
    `INSERT INTO seller_ad_campaigns
      (seller_role, seller_id, name, type, placement, product_id, headline, image_path, video_path, link_url, budget, daily_cap, cpc, start_date, end_date, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
    [
      seller.role,
      seller.id,
      v.name,
      v.type,
      v.placement,
      v.product_id || null,
      v.headline || null,
      image,
      v.type === "video" ? v.video_path : null,
      v.link_url || null,
      v.budget,
      v.daily_cap,
      cpc,
      v.start_date,
      v.end_date || null,
    ],
  );
  await notifySeller(
    seller,
    "ads",
    `Your ad “${v.name}” is ${v.start_date === today() ? "live" : "scheduled"}`,
    `Up to ₹${v.daily_cap} a day, ₹${v.budget} in total. Clicks cost ₹${cpc}.`,
    "/seller/ads",
  );
  revalidatePath("/seller", "layout");
  return ok(v.start_date === today() ? "Your ad is live — watch the clicks come in" : "Your ad is scheduled", insertId);
}

const StatusInput = z.object({ id: z.coerce.number().int().positive(), to: z.enum(["active", "paused", "ended"]) });

export async function setCampaignStatusAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const parsed = StatusInput.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail("Unknown campaign.");
  const { id, to } = parsed.data;
  const c = await getCampaign(seller, id);
  if (!c) return fail("That campaign isn't yours.");
  if (c.status === "ended") return fail("Ended campaigns can't be restarted — create a new one.");
  if (to === "active" && Number(c.spend) >= Number(c.budget)) return fail("This campaign has used its budget.");
  await exec("UPDATE seller_ad_campaigns SET status = ? WHERE id = ? AND seller_role = ? AND seller_id = ?", [to, id, seller.role, seller.id]);
  revalidatePath("/seller", "layout");
  return ok(to === "active" ? "Ad resumed" : to === "paused" ? "Ad paused — no clicks will be charged" : "Ad ended");
}
