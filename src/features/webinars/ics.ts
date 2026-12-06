import { utc, type WebinarFull } from "./types";

// iCalendar (.ics) for one event. Pure; used by the route handler /webinars/[slug]/ics and for Google Calendar links.
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
// RFC 5545: lines are at most 75 octets; continuation lines start with a space.
function fold(line: string): string {
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (bytes + b > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}

export function whereText(w: Pick<WebinarFull, "mode" | "venue" | "address" | "city" | "state" | "country">): string {
  if (w.mode === "online") return "Online";
  const place = [w.venue, w.address ?? [w.city, w.state, w.country].filter(Boolean).join(", ")].filter(Boolean).join(", ");
  return w.mode === "hybrid" ? `${place} (also online)` : place;
}

export function buildIcs(w: WebinarFull, pageUrl: string, joinUrl?: string | null): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sky Brand//Webinars//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:webinar-${w.id}-${w.slug}@skybrand.in`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(utc(w.starts_at))}`,
    `DTEND:${stamp(utc(w.ends_at))}`,
    `SUMMARY:${esc(w.title)}`,
    `DESCRIPTION:${esc([w.summary ?? "", `Hosted by ${w.host_name}.`, joinUrl ? `Join: ${joinUrl}` : "", `Details: ${pageUrl}`].filter(Boolean).join("\n"))}`,
    `LOCATION:${esc(joinUrl && w.mode !== "offline" ? joinUrl : whereText(w))}`,
    `URL:${pageUrl}`,
    w.status === "cancelled" ? "STATUS:CANCELLED" : "STATUS:CONFIRMED",
    "BEGIN:VALARM",
    "TRIGGER:-PT1H",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc(w.title)} starts in 1 hour`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

export function googleCalendarUrl(w: WebinarFull, pageUrl: string): string {
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: w.title,
    dates: `${stamp(utc(w.starts_at))}/${stamp(utc(w.ends_at))}`,
    details: `${w.summary ?? ""}\n\nDetails: ${pageUrl}`,
    location: whereText(w),
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}
