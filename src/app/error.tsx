"use client";

import { useEffect } from "react";
import { Character } from "@/components/ui/characters";

// TV: friendly error screen. Shows Skye, a plain sentence and a retry button; the technical digest stays small for support.
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main className="grid min-h-dvh place-items-center bg-mist px-6 py-16 text-center">
      <div className="max-w-md">
        <div className="flex justify-center"><Character pose="shield" mood="worried" size={160} /></div>
        <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight">Something went wrong on our side</h1>
        <p className="mt-2 text-muted">Your work is safe. Try again in a moment, and if it keeps happening, tell our team.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <button type="button" onClick={reset} className="inline-flex h-11 items-center rounded-full bg-brand px-5 text-[14px] font-semibold text-white shadow-glow hover:bg-brand-600">Try again</button>
          <a href="/support" className="inline-flex h-11 items-center rounded-full border border-line bg-white px-5 text-[14px] font-semibold hover:border-ink">Talk to support</a>
        </div>
        {error.digest && <p className="mt-5 font-mono text-[11px] text-faint">Reference {error.digest}</p>}
      </div>
    </main>
  );
}
