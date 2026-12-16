"use client";

import { useEffect, useState } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { ui } from "../types";

const post = (slug: string, event: string, lang: string) => {
  try {
    void fetch("/api/tours/progress", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, event, lang }), keepalive: true }).catch(() => 0);
  } catch { /* offline */ }
};

/** Counts one view of a public tutorial page (the server throttles repeats). */
export function ViewBeacon({ slug, lang }: { slug: string; lang: string }) {
  useEffect(() => { post(slug, "view", lang); }, [slug, lang]);
  return null;
}

export function HelpfulVote({ slug, lang }: { slug: string; lang: string }) {
  const [voted, setVoted] = useState(false);
  if (voted) return <p className="text-[14px] font-semibold text-ok" role="status">{ui(lang, "thanks")}</p>;
  return (
    <div className="flex flex-wrap items-center gap-2 text-[14px]">
      <span className="font-semibold">{ui(lang, "helpful")}</span>
      <button type="button" onClick={() => { setVoted(true); post(slug, "helpful", lang); }} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-4 font-semibold hover:border-ok hover:text-ok"><ThumbsUp className="size-4" /> {ui(lang, "yes")}</button>
      <button type="button" onClick={() => { setVoted(true); post(slug, "unhelpful", lang); }} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-4 font-semibold hover:border-sale hover:text-sale"><ThumbsDown className="size-4" /> {ui(lang, "no")}</button>
    </div>
  );
}
