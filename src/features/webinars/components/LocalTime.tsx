"use client";

import { useEffect, useState } from "react";
import { dateLong, IST, timeShort, tzAbbr } from "../time";
import { utc } from "../types";

/**
 * Date and time of an event: always in IST (same on server and browser) and, after mount, also in the viewer's own zone.
 * `block` shows two lines; the default is one compact line.
 */
export function LocalTime({ startsAt, endsAt, tz, block, className }: { startsAt: string; endsAt?: string; tz?: string; block?: boolean; className?: string }) {
  const [viewer, setViewer] = useState<string | null>(null);
  useEffect(() => {
    try {
      setViewer(Intl.DateTimeFormat().resolvedOptions().timeZone);
    } catch {
      setViewer(null);
    }
  }, []);
  const s = utc(startsAt);
  const e = endsAt ? utc(endsAt) : null;
  const range = (z: string) => `${timeShort(s, z)}${e ? ` – ${timeShort(e, z)}` : ""} ${tzAbbr(s, z)}`;
  const eventTz = tz && tz !== IST ? tz : null;
  const showViewer = viewer && viewer !== IST && viewer !== eventTz;
  if (!block) {
    return (
      <span className={className} suppressHydrationWarning>
        {dateLong(s)} · {timeShort(s)} IST
        {showViewer && <span className="text-muted"> · {timeShort(s, viewer!)} your time</span>}
      </span>
    );
  }
  return (
    <span className={className} suppressHydrationWarning>
      <span className="block font-semibold">{dateLong(s)}</span>
      <span className="block">{range(IST)}</span>
      {eventTz && <span className="block text-muted">{range(eventTz)} (event local time)</span>}
      {showViewer && (
        <span className="block text-brand">
          {dateLong(s, viewer!)}, {range(viewer!)} (your time)
        </span>
      )}
    </span>
  );
}
