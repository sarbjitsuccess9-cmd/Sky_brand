import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/session";
import { allow } from "@/lib/rateLimit";
import { sameOrigin } from "@/lib/origin";
import { listFor, markReadFor, unreadByTopic, unreadFor } from "@/features/notifications/queries";
import { isTopic } from "@/features/notifications/types";

// The shared bell polls this (cheap: ?count=1 is one indexed COUNT). Always scoped to the signed-in member.
//   GET  /api/notifications?count=1                 → { unread }
//   GET  /api/notifications?limit=20&topic=&unread=1&before=<id>  → { items, hasMore, unread, byTopic }
//   POST /api/notifications { ids?: number[], topic? }            → mark read (no ids = everything / one topic)
const noStore = { "Cache-Control": "private, no-store" };

export async function GET(req: NextRequest) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });
  if (!allow(`notif-get:${s.role}:${s.uid}`, 240, 60_000)) return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: noStore });
  const who = { role: s.role, id: s.uid };
  const q = req.nextUrl.searchParams;
  if (q.get("count") === "1") return NextResponse.json({ unread: await unreadFor(who) }, { headers: noStore });
  const topic = q.get("topic") ?? undefined;
  const [list, unread, byTopic] = await Promise.all([
    listFor(who, { topic: isTopic(topic) ? topic : undefined, unreadOnly: q.get("unread") === "1", before: Number(q.get("before")) || undefined, limit: Number(q.get("limit")) || 20, excludeThreads: q.get("threads") === "0" }),
    unreadFor(who),
    unreadByTopic(who),
  ]);
  return NextResponse.json({ ...list, unread, byTopic }, { headers: noStore });
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403, headers: noStore });
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });
  if (!allow(`notif-read:${s.role}:${s.uid}`, 120, 60_000)) return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: noStore });
  const b = (await req.json().catch(() => ({}))) as { ids?: unknown; topic?: unknown };
  const ids = Array.isArray(b.ids) ? b.ids.map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 200) : undefined;
  const topic = typeof b.topic === "string" && isTopic(b.topic) ? b.topic : undefined;
  const changed = await markReadFor({ role: s.role, id: s.uid }, { ids, topic });
  return NextResponse.json({ changed, unread: await unreadFor({ role: s.role, id: s.uid }) }, { headers: noStore });
}
