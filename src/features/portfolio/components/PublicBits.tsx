"use client";

import { useActionState } from "react";
import { Printer } from "lucide-react";
import { portfolioMessageAction } from "../actions";

export function PrintButton() {
  return <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-lg bg-black px-4 py-2 text-[13px] font-semibold text-white print:hidden"><Printer className="size-4" /> Save as PDF / Print</button>;
}

export function MessageForm({ slug }: { slug: string }) {
  const [s, action, pending] = useActionState(portfolioMessageAction, undefined);
  if (s?.ok) return <p role="status" className="rounded-xl border border-[var(--pf-line)] p-5 font-semibold">{s.message}</p>;
  const f = "w-full rounded-lg border border-[var(--pf-line)] bg-transparent px-4 py-3 text-[15px] outline-none focus:border-[var(--pf-accent)]";
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="slug" value={slug} />
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />
      <div className="grid gap-3 sm:grid-cols-2">
        <input name="name" required minLength={2} maxLength={120} placeholder="Your name" aria-label="Your name" className={f} />
        <input name="contact" required maxLength={150} placeholder="Your email or phone" aria-label="Your email or phone" className={f} />
      </div>
      <textarea name="message" required minLength={5} maxLength={1500} rows={4} placeholder="Tell them about the project or the role" aria-label="Message" className={f} />
      {s?.ok === false && <p role="alert" className="text-[14px] font-semibold text-red-600">{s.error}</p>}
      <button disabled={pending} className="h-12 rounded-lg bg-[var(--pf-accent)] px-6 font-semibold text-white disabled:opacity-60 sm:w-fit">{pending ? "Sending…" : "Send message"}</button>
    </form>
  );
}
