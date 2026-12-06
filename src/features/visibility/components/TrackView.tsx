"use client";

import { useEffect } from "react";
import { track } from "./beacon";

/** Drop on a detail page to count a (de-duplicated) view: <TrackView kind="course" id={course.id} /> */
export function TrackView({ kind, id, role }: { kind: "product" | "service" | "course" | "webinar" | "brand"; id: number; role?: "entrepreneur" | "vendor" | "retailer" | "sky" }) {
  useEffect(() => {
    track({ t: "view", kind, id, role });
  }, [kind, id, role]);
  return null;
}
