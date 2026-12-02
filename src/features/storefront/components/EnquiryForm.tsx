"use client";

import { useState, useTransition } from "react";
import { CalendarClock, CheckCircle2, Loader2, Send } from "lucide-react";
import { cn } from "@/lib/utils";
import { sendStoreEnquiryAction } from "../actions";

type Kind = "booking" | "table" | "prescription" | "quote" | "demo";

const COPY: Record<Kind, { title: string; button: string; when: string | null; qty: string | null; message: string; done: string }> = {
  booking: { title: "Book an appointment", button: "Request my slot", when: "Preferred date & time", qty: null, message: "What do you need help with?", done: "Request sent — we'll confirm your slot shortly." },
  table: { title: "Reserve a table", button: "Reserve my table", when: "Date & time", qty: "Guests", message: "Occasion, allergies or seating preference", done: "Table requested — we'll call to confirm." },
  prescription: { title: "Send your prescription", button: "Request medicines", when: null, qty: null, message: "List the medicines (as written by your doctor) or ask a pharmacist", done: "Got it — our pharmacist will call you back." },
  quote: { title: "Request a bulk quote", button: "Get my quote", when: null, qty: "Quantity / MOQ", message: "Products, specs, delivery city and timeline", done: "Quote request received — expect pricing within a working day." },
  demo: { title: "Talk to sales", button: "Book a demo", when: "Preferred date & time", qty: "Team size / servers", message: "What are you running today?", done: "Thanks — an engineer will reach out to set up your demo." },
};

/** Storefront enquiry (booking, table, prescription, bulk quote, demo) → sky_store_enquiries. Styled by the store theme vars. */
export function EnquiryForm({ slug, kind, card, pill }: { slug: string; kind: Kind; card: string; pill: string }) {
  const c = COPY[kind];
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const field = cn("h-12 w-full border border-[var(--s-line)] bg-[var(--s-bg)] px-4 text-[15px] outline-none transition focus:border-[var(--s-accent)]", card === "rounded-none" ? "rounded-none" : "rounded-xl");

  if (done)
    return (
      <div className={cn("flex flex-col items-center gap-3 border border-[var(--s-line)] bg-[var(--s-soft)] p-8 text-center", card)}>
        <CheckCircle2 className="size-10 text-[var(--s-accent)]" />
        <p className="text-lg font-semibold">{c.done}</p>
      </div>
    );

  return (
    <form
      className={cn("grid gap-3 border border-[var(--s-line)] bg-[var(--s-soft)] p-5 sm:p-6", card)}
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setError(null);
        start(async () => {
          const r = await sendStoreEnquiryAction({
            slug,
            kind,
            name: String(f.get("name") ?? ""),
            phone: String(f.get("phone") ?? ""),
            email: String(f.get("email") ?? ""),
            preferredAt: String(f.get("when") ?? ""),
            quantity: String(f.get("qty") ?? ""),
            message: String(f.get("message") ?? ""),
          });
          if (r.ok) setDone(true);
          else setError(r.error);
        });
      }}
    >
      <p className="flex items-center gap-2 text-lg font-semibold">
        <CalendarClock className="size-5 text-[var(--s-accent)]" /> {c.title}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <input name="name" required minLength={2} maxLength={120} placeholder="Your name" aria-label="Your name" className={field} />
        <input name="phone" required inputMode="tel" maxLength={15} placeholder="Phone / WhatsApp" aria-label="Phone" className={field} />
        <input name="email" type="email" maxLength={150} placeholder="Email (optional)" aria-label="Email" className={field} />
        {c.when && <input name="when" type="datetime-local" aria-label={c.when} title={c.when} className={field} />}
        {c.qty && <input name="qty" maxLength={60} placeholder={c.qty} aria-label={c.qty} className={field} />}
      </div>
      <textarea name="message" rows={3} maxLength={2000} placeholder={c.message} aria-label={c.message} className={cn(field, "h-auto py-3")} />
      {error && <p className="text-[13px] font-semibold text-red-500">{error}</p>}
      <button type="submit" disabled={pending} className={cn("inline-flex h-12 items-center justify-center gap-2 bg-[var(--s-accent)] px-6 font-semibold text-[var(--s-on-accent)] transition hover:brightness-110 disabled:opacity-60", pill)}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} {c.button}
      </button>
    </form>
  );
}
