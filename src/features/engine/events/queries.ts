import "server-only";
import { query } from "@/lib/db";

// Masterclasses, webinars and meetups (sky_events, shared with the Seller Hub). RSVPs from any member in sky_event_attendees.
export type EngineEvent = {
  id: number;
  slug: string;
  title: string;
  kind: string;
  summary: string | null;
  mode: "online" | "offline";
  city: string | null;
  venue: string | null;
  starts_at: string;
  ends_at: string | null;
  image_path: string | null;
  link_url: string | null;
  going: number;
  mine: number;
};

export async function upcomingEvents(role: string, uid: number): Promise<EngineEvent[]> {
  return query<EngineEvent>(
    `SELECT e.id, e.slug, e.title, e.kind, e.summary, e.mode, e.city, e.venue, e.starts_at, e.ends_at, e.image_path, e.link_url,
            (SELECT COUNT(*) FROM sky_event_attendees a WHERE a.event_id = e.id) + (SELECT COUNT(*) FROM sky_event_rsvps r WHERE r.event_id = e.id) AS going,
            EXISTS (SELECT 1 FROM sky_event_attendees a WHERE a.event_id = e.id AND a.user_role = ? AND a.user_id = ?) AS mine
     FROM sky_events e WHERE e.status = 1 AND COALESCE(e.ends_at, e.starts_at) >= NOW() - INTERVAL 2 HOUR
     ORDER BY e.starts_at LIMIT 30`,
    [role, uid],
  );
}
