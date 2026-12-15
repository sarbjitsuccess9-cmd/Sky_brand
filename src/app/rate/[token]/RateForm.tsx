"use client";

import { useState, useTransition } from "react";
import { Star } from "lucide-react";
import { rateAction } from "./actions";

export function RateForm({ token, name }: { token: string; name: string }) {
  const [stars, setStars] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  if (done) return <p className="rounded-2xl bg-ok/10 p-5 text-center font-semibold text-ok" data-testid="rated">Thank you. {name} will see your note.</p>;
  return (
    <div className="space-y-4">
      <div className="flex justify-center gap-1" role="radiogroup" aria-label="Your rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setStars(n)} onMouseEnter={() => setHover(n)} onMouseLeave={() => setHover(0)} className="grid size-12 place-items-center">
            <Star className={`size-9 ${(hover || stars) >= n ? "fill-gold text-gold" : "text-line"}`} />
          </button>
        ))}
      </div>
      <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} maxLength={800} placeholder="Anything you'd like to add? (optional)" className="w-full rounded-xl border border-line p-3 text-sm outline-none focus:border-brand" />
      {err && <p className="text-center text-sm text-sale">{err}</p>}
      <button disabled={!stars || pending} onClick={() => start(async () => { const r = await rateAction(token, stars, comment); if (r.ok) setDone(true); else setErr("This link was already used or has expired."); })} className="h-12 w-full rounded-full bg-brand text-sm font-semibold text-white disabled:opacity-50">Send my rating</button>
    </div>
  );
}
