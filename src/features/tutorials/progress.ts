import "server-only";
import { exec, one } from "@/lib/db";
import { emitEvent } from "@/features/automation/emit";
import { notify } from "@/features/notifications/notify";
import { audienceOk, tourBySlug } from "./queries";

/** Everything the browser can tell us about a tour. Guests only count towards views/helpful; signed-in people also get saved progress. */
export const TOUR_EVENTS = ["view", "offer", "start", "step", "complete", "skip", "exit", "replay", "dismiss", "helpful", "unhelpful"] as const;
export type TourEvent = (typeof TOUR_EVENTS)[number];
const GUEST_OK: TourEvent[] = ["view", "helpful", "unhelpful"];
// one vote / one view per person per tutorial per hour is plenty; stops a script from inflating the numbers
const THROTTLED: TourEvent[] = ["view", "offer", "helpful", "unhelpful"];

export async function recordTourEvent(i: { slug: string; event: string; step?: number | null; lang?: string | null; role: string | null; uid: number | null; preview?: boolean }): Promise<{ ok: boolean }> {
  const ev = i.event as TourEvent;
  if (!(TOUR_EVENTS as readonly string[]).includes(ev)) return { ok: false };
  const signedIn = !!i.role && !!i.uid;
  if (!signedIn && !GUEST_OK.includes(ev)) return { ok: false };
  const tour = await tourBySlug(i.slug);
  if (!tour || (tour.status !== "published" && !i.preview) || (tour.panel !== "site" && !audienceOk(tour.audience, i.role))) return { ok: false };
  if (i.preview) return { ok: true }; // staff previewing a draft never counts
  const step = Number.isFinite(i.step) ? Math.max(0, Math.min(200, Math.round(i.step as number))) : null;
  const lang = (i.lang ?? "en").slice(0, 8).replace(/[^a-z-]/gi, "") || "en";

  if (THROTTLED.includes(ev)) {
    const recent = await one<{ n: number }>(
      `SELECT COUNT(*) AS n FROM sky_tour_events WHERE tour_id = ? AND event = ? AND created_at > (NOW() - INTERVAL 1 HOUR) AND ${signedIn ? "user_role = ? AND user_id = ?" : "user_role IS NULL"}`,
      signedIn ? [tour.id, ev, i.role, i.uid] : [tour.id, ev],
    );
    if (signedIn && (recent?.n ?? 0) > 0) return { ok: true };
    if (!signedIn && (recent?.n ?? 0) > 400) return { ok: true }; // anonymous floor: cannot tell people apart, just cap the hourly total
  }
  await exec("INSERT INTO sky_tour_events (tour_id, event, step_index, user_role, user_id, lang) VALUES (?, ?, ?, ?, ?, ?)", [tour.id, ev, step, signedIn ? i.role : null, signedIn ? i.uid : null, lang]);
  if (!signedIn) return { ok: true };

  const key = [i.role, i.uid, tour.id];
  if (ev === "start" || ev === "replay") {
    await exec(
      `INSERT INTO sky_tour_progress (user_role, user_id, tour_id, status, step_index, max_step, runs) VALUES (?, ?, ?, 'started', 0, 0, 1)
       ON DUPLICATE KEY UPDATE runs = runs + IF(status = 'started', 0, 1), status = 'started', step_index = 0, max_step = IF(status = 'started', max_step, 0), completed_at = NULL`, key,
    );
  } else if (ev === "step" && step != null) {
    await exec(
      `INSERT INTO sky_tour_progress (user_role, user_id, tour_id, status, step_index, max_step) VALUES (?, ?, ?, 'started', ?, ?)
       ON DUPLICATE KEY UPDATE status = IF(status = 'completed', status, 'started'), step_index = IF(status = 'completed', step_index, VALUES(step_index)), max_step = GREATEST(max_step, VALUES(max_step))`, [...key, step, step],
    );
  } else if (ev === "complete") {
    await exec(
      `INSERT INTO sky_tour_progress (user_role, user_id, tour_id, status, step_index, max_step, completed_at) VALUES (?, ?, ?, 'completed', ?, ?, NOW())
       ON DUPLICATE KEY UPDATE status = 'completed', completed_at = NOW(), step_index = VALUES(step_index), max_step = GREATEST(max_step, VALUES(max_step))`, [...key, step ?? 0, step ?? 0],
    );
    void emitEvent("tutorial.completed", { slug: tour.slug, title: tour.title, userRole: i.role, userId: i.uid }, { role: i.role!, id: i.uid! });
    if (tour.next_slug) {
      const next = await tourBySlug(tour.next_slug);
      if (next && next.status === "published" && audienceOk(next.audience, i.role)) {
        const href = next.route && !next.route.endsWith("/*") ? next.route : next.panel === "engine" ? "/engine" : `/${next.panel}`;
        void notify({ to: { role: i.role!, id: i.uid! }, topic: "learning", kind: "tutorial", title: `Nice work. Next up: ${next.title}`, body: next.summary || "A short guided tour is ready for you.", link: `${href}${href.includes("?") ? "&" : "?"}tour=${next.slug}`, dedupe: `tour-next:${tour.slug}`, once: true, channels: [] });
      }
    }
  } else if (ev === "skip") {
    await exec(
      `INSERT INTO sky_tour_progress (user_role, user_id, tour_id, status, step_index, max_step) VALUES (?, ?, ?, 'skipped', ?, ?)
       ON DUPLICATE KEY UPDATE status = IF(status = 'completed', status, 'skipped'), step_index = IF(status = 'completed', step_index, VALUES(step_index))`, [...key, step ?? 0, step ?? 0],
    );
  } else if (ev === "dismiss") {
    await exec(
      `INSERT INTO sky_tour_progress (user_role, user_id, tour_id, status) VALUES (?, ?, ?, 'dismissed')
       ON DUPLICATE KEY UPDATE status = IF(status IN ('completed','started'), status, 'dismissed')`, key,
    );
  }
  return { ok: true };
}
