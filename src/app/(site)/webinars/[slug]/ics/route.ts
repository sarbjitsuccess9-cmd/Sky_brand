import { env } from "@/lib/env";
import { buildIcs } from "@/features/webinars/ics";
import { findRegistration, getWebinar } from "@/features/webinars/queries";
import { getSession } from "@/lib/session";

// Add-to-calendar file. With a valid ticket token (?t=) the event also carries that person's join link.
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const w = await getWebinar(slug);
  if (!w) return new Response("Not found", { status: 404 });
  const t = new URL(req.url).searchParams.get("t") ?? undefined;
  const reg = t ? await findRegistration(w.id, await getSession(), t) : null;
  const join = reg && w.mode !== "offline" && w.join_url ? `${env.appUrl}/webinars/${w.slug}/join?t=${reg.token}` : null;
  const body = buildIcs(w, `${env.appUrl}/webinars/${w.slug}`, join);
  return new Response(body, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="${w.slug}.ics"`, "Cache-Control": "private, max-age=60" } });
}
