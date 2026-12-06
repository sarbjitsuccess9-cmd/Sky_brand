import "server-only";
import { createHash } from "node:crypto";
import { exec, one } from "@/lib/db";
import { allow } from "@/lib/rateLimit";
import { z } from "zod";

// Page-view / impression / click tracking with simple protection: bots are ignored, one visitor counts once per day
// (views) or per hour (impressions, clicks), and each IP is limited to 120 events a minute.
// Product view counters (product_list.*_views) are still bumped by the product page itself; here products only
// get a de-duplicated hit row. Courses, experts, webinars and brands are counted from these hits (last 30 days).

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|curl|wget|python|httpclient/i;

export const TrackEvent = z.discriminatedUnion("t", [
  z.object({ t: z.literal("view"), kind: z.enum(["product", "service", "course", "webinar", "brand"]), id: z.coerce.number().int().min(0).max(2_000_000_000), role: z.enum(["entrepreneur", "vendor", "retailer", "sky"]).optional() }),
  z.object({ t: z.literal("imp"), hid: z.coerce.number().int().positive().max(2_000_000_000) }),
  z.object({ t: z.literal("clk"), hid: z.coerce.number().int().positive().max(2_000_000_000) }),
]);
export const TrackBody = z.object({ events: z.array(TrackEvent).min(1).max(30) });
export type TrackEventT = z.infer<typeof TrackEvent>;

export const visitorHash = (vid: string, ip: string, ua: string) => createHash("sha256").update(`${vid}|${ip}|${ua}`).digest("hex").slice(0, 16);

/** Returns how many events were counted. */
export async function trackEvents(events: TrackEventT[], who: { ip: string; ua: string; vid: string }): Promise<number> {
  if (!who.ua || BOT.test(who.ua)) return 0;
  if (!allow(`trk:${who.ip}`, 120, 60_000)) return 0;
  const visitor = visitorHash(who.vid, who.ip, who.ua);
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const hour = now.toISOString().slice(0, 13);
  let counted = 0;
  for (const e of events) {
    if (e.t === "view") {
      const key = e.kind === "brand" ? `brand:${e.role ?? "entrepreneur"}:${e.id}` : `${e.kind}:${e.id}`;
      const r = await exec("INSERT IGNORE INTO sky_view_hits (kind, scope_key, visitor, bucket) VALUES ('view', ?, ?, ?)", [key, visitor, day]);
      counted += r.affectedRows;
      continue;
    }
    const exists = await one("SELECT id FROM sky_highlights WHERE id = ? AND is_active = 1", [e.hid]);
    if (!exists) continue;
    const kind = e.t === "imp" ? "imp" : "clk";
    const r = await exec("INSERT IGNORE INTO sky_view_hits (kind, scope_key, visitor, bucket) VALUES (?, ?, ?, ?)", [kind, `hl:${e.hid}`, visitor, hour]);
    if (!r.affectedRows) continue;
    counted++;
    await exec(
      `INSERT INTO sky_highlight_stats (highlight_id, day, impressions, clicks) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE impressions = impressions + VALUES(impressions), clicks = clicks + VALUES(clicks)`,
      [e.hid, day, kind === "imp" ? 1 : 0, kind === "clk" ? 1 : 0],
    );
  }
  return counted;
}
