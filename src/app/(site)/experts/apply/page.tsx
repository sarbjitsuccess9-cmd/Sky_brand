import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, Clock, IndianRupee, Users, XCircle } from "lucide-react";
import { requireRole } from "@/lib/session";
import { myListing } from "@/features/experts/listingQueries";
import { ApplyForm } from "@/features/experts/components/ApplyForm";

export const metadata: Metadata = { title: "List your consultancy" };

export default async function ApplyExpertPage() {
  const s = await requireRole(["customer", "entrepreneur", "vendor", "retailer", "network", "franchise"], "/experts/apply");
  const listing = await myListing(s);
  return (
    <div className="wrap grid gap-8 pb-20 pt-6 lg:grid-cols-[1fr_380px]">
      <div>
        <p className="eyebrow text-brand">Experts · Become one</p>
        <h1 className="mt-1 font-display text-[34px] font-extrabold leading-tight tracking-[-0.03em] sm:text-[42px]">
          Your experience can build <span className="font-serif font-normal italic text-gradient">someone&apos;s business.</span>
        </h1>
        <p className="mt-2 max-w-xl text-[15px] text-muted">
          Run a soap factory, a trading desk, a clinic or a sales team? List your consultancy on Sky Brand and meet founders who need exactly what you know.
        </p>
        {listing && (
          <div className="mt-5 flex items-start gap-3 rounded-2xl border border-line bg-white p-4">
            {listing.listing_status === "approved" ? <BadgeCheck className="size-5 text-ok" /> : listing.listing_status === "pending" ? <Clock className="size-5 text-warn" /> : <XCircle className="size-5 text-sale" />}
            <div className="text-[14px]">
              <p className="font-semibold">
                {listing.listing_status === "approved" ? "You're live on Sky Brand Experts" : listing.listing_status === "pending" ? "Your profile is being reviewed" : "Your profile needs a few changes"}
              </p>
              {listing.review_note && <p className="text-muted">Note from our team: {listing.review_note}</p>}
              {listing.listing_status === "approved" && (
                <Link href={`/experts/${listing.slug}`} className="font-semibold text-brand">View my public profile →</Link>
              )}
            </div>
          </div>
        )}
        <div className="mt-6 rounded-3xl border border-line bg-white p-5 shadow-card sm:p-7">
          <ApplyForm listing={listing} name={s.name} email={s.email} />
        </div>
      </div>
      <aside className="space-y-3 lg:sticky lg:top-28 lg:self-start">
        {[
          { icon: Users, title: "Founders come to you", body: "Your profile appears on /experts and in the Business Engine for every new entrepreneur." },
          { icon: IndianRupee, title: "You set the price", body: "Per-hour prices for Zoom, face to face, calls or chat. Members pay online once you confirm." },
          { icon: BadgeCheck, title: "Reviewed by people", body: "Our experts desk checks every profile within one working day. Your phone and email stay private." },
        ].map((r) => (
          <div key={r.title} className="flex gap-3 rounded-2xl border border-line bg-white p-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand"><r.icon className="size-5" /></span>
            <div>
              <p className="text-[14px] font-semibold">{r.title}</p>
              <p className="text-[12.5px] text-muted">{r.body}</p>
            </div>
          </div>
        ))}
      </aside>
    </div>
  );
}
