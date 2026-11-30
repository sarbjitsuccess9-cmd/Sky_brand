"use server";

import { revalidatePath } from "next/cache";
import { exec } from "@/lib/db";
import { saveUpload, UploadError } from "@/lib/storage";
import { field } from "@/lib/utils";
import { engineUid, fail, ok, type ActionResult } from "../shared/context";
import { completion, getBrandProfile, LEGAL_TYPES } from "./queries";

const URL_FIELDS = ["website_url", "linkedin_url", "facebook_url", "instagram_url", "twitter_url", "youtube_url"] as const;

export async function saveBrandAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const name = field(fd, "business_name");
  if (!name) return fail("Your brand needs a name.");
  const legal = field(fd, "business_type");
  if (legal && !LEGAL_TYPES.some((l) => l.value === legal)) return fail("Choose a business type from the list.");
  const pin = field(fd, "business_pincode");
  if (pin && !/^[0-9A-Za-z -]{4,10}$/.test(pin)) return fail("Enter a valid PIN / postal code.");

  const urls: Record<string, string | null> = {};
  for (const k of URL_FIELDS) {
    let v = field(fd, k);
    if (k === "instagram_url" && v.startsWith("@")) v = `instagram.com/${v.slice(1)}`;
    if (v && !/^https?:\/\//i.test(v)) v = `https://${v}`;
    urls[k] = v || null;
  }

  let logo: string | null = null;
  let banner: string | null = null;
  try {
    logo = await saveUpload(fd.get("logo") as File | null, `brands/${uid}`);
    banner = await saveUpload(fd.get("banner") as File | null, `brands/${uid}`);
  } catch (e) {
    return fail(e instanceof UploadError ? e.message : "Upload failed. Try a smaller image.");
  }
  const num = (k: string) => {
    const v = field(fd, k).replace(/[^0-9.]/g, "");
    return v ? Number(v) : null;
  };

  await exec(
    `UPDATE eb_vendor_list SET
       business_name = ?, business_type = ?, business_category = ?, business_subcategory = ?, business_description = ?,
       industry_sector = ?, years_in_business = ?, employee_count = ?, annual_turnover = ?,
       business_address = ?, business_city = ?, business_state = ?, business_pincode = ?, business_country = ?,
       website_url = ?, linkedin_url = ?, facebook_url = ?, instagram_url = ?, twitter_url = ?, youtube_url = ?,
       personal_message = ?, business_achievements = ?,
       profile_image = COALESCE(?, profile_image), banner_image = COALESCE(?, banner_image)
     WHERE id = ?`,
    [
      name,
      legal || null,
      field(fd, "business_category") || null,
      field(fd, "business_subcategory") || null,
      field(fd, "business_description") || null,
      field(fd, "industry_sector") || null,
      num("years_in_business"),
      num("employee_count"),
      num("annual_turnover"),
      field(fd, "business_address") || null,
      field(fd, "business_city") || null,
      field(fd, "business_state") || null,
      pin || null,
      field(fd, "business_country") || "India",
      urls.website_url,
      urls.linkedin_url,
      urls.facebook_url,
      urls.instagram_url,
      urls.twitter_url,
      urls.youtube_url,
      field(fd, "personal_message") || null,
      field(fd, "business_achievements") || null,
      logo,
      banner,
      uid,
    ],
  );
  const p = await getBrandProfile(uid);
  if (p) await exec("UPDATE eb_vendor_list SET profile_completion_percentage = ? WHERE id = ?", [completion(p), uid]);
  revalidatePath("/engine", "layout");
  return ok("Brand profile saved");
}
