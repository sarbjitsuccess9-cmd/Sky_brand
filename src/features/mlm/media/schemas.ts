import { z } from "zod";

// Admin forms for dashboard videos and ads. Paths must be same-site (/media/…, /uploads/…, /mlm-media/…) or https URLs.
const asset = z
  .string()
  .trim()
  .max(255)
  .refine((v) => /^\/(media|uploads|mlm-media)\/[^\s]+$/.test(v) || /^https:\/\/[^\s]+$/.test(v), "Use a file from the library, an upload, or an https link");
const optAsset = z
  .string()
  .trim()
  .max(255)
  .optional()
  .transform((v) => v || null)
  .refine((v) => v === null || /^\/(media|uploads|mlm-media)\/[^\s]+$/.test(v) || /^https:\/\/[^\s]+$/.test(v), "Use a file from the library, an upload, or an https link");
const audience = z.enum(["all", "leaders", "new"]);
const num = z.coerce.number().int().min(0).max(9999);
const when = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v.replace("T", " ") + (v.length === 16 ? ":00" : "") : null))
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(v), "Use a valid date and time");

export const videoSchema = z.object({
  id: z.coerce.number().int().optional(),
  title: z.string().trim().min(2, "Give the video a title").max(160),
  summary: z.string().trim().max(400).optional().transform((v) => v || null),
  video_url: asset,
  poster_url: optAsset,
  transcript: z.string().trim().max(8000).optional().transform((v) => v || null),
  audience,
  sort_order: num,
  is_active: z.boolean(),
});

export const adSchema = z
  .object({
    id: z.coerce.number().int().optional(),
    title: z.string().trim().min(2, "Give the ad a title").max(160),
    kind: z.enum(["banner", "video"]),
    image_url: optAsset,
    video_url: optAsset,
    link_url: z
      .string()
      .trim()
      .max(500)
      .optional()
      .transform((v) => v || null)
      .refine((v) => v === null || /^\/(?!\/)/.test(v) || /^https?:\/\/[^\s]+$/i.test(v), "The link must be a page on this site (/network/shop) or an https:// address"),
    cta: z.string().trim().max(40).optional().transform((v) => v || null),
    audience,
    starts_at: when,
    ends_at: when,
    sort_order: num,
    is_active: z.boolean(),
  })
  .refine((v) => (v.kind === "video" ? Boolean(v.video_url) : Boolean(v.image_url)), { message: "Add a picture for a banner ad or a video file for a video ad", path: ["image_url"] })
  .refine((v) => !v.starts_at || !v.ends_at || v.starts_at <= v.ends_at, { message: "The end must be after the start", path: ["ends_at"] });
