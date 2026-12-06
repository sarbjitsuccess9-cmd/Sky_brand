import { NextResponse } from "next/server";
import { exec, one } from "@/lib/db";

// Tracked join link: marks attendance (join click) when the event is about to start or running, then sends the person to the meeting.
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const back = (q = "") => NextResponse.redirect(new URL(`/webinars/${slug}${q}`, req.url));
  const t = new URL(req.url).searchParams.get("t") ?? "";
  if (!/^[a-f0-9]{32}$/.test(t)) return back();
  const r = await one<{ id: number; join_url: string | null; near: number; certificate: number; webinar_id: number; pay_status: string }>(
    `SELECT r.id, w.join_url, (UTC_TIMESTAMP() BETWEEN w.starts_at - INTERVAL 30 MINUTE AND w.ends_at + INTERVAL 30 MINUTE) AS near, w.certificate, w.id AS webinar_id, r.pay_status
     FROM webinar_registrations r JOIN webinars w ON w.id = r.webinar_id WHERE r.token = ? AND w.slug = ? AND r.status = 'registered' AND w.status = 'published'`,
    [t, slug],
  );
  if (!r || !r.join_url || r.pay_status === "pending") return back(`?t=${t}`);
  if (r.near) {
    await exec(
      "UPDATE webinar_registrations SET attended = 1, attended_at = COALESCE(attended_at, UTC_TIMESTAMP()), attend_via = COALESCE(attend_via, 'join_click'), certificate_no = COALESCE(certificate_no, ?) WHERE id = ?",
      [r.certificate ? `SKY-W${r.webinar_id}-${String(r.id).padStart(5, "0")}` : null, r.id],
    );
  }
  return NextResponse.redirect(r.join_url);
}
