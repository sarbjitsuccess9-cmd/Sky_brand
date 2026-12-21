// Business models: how a business sells. Safe on server and client (no imports).
// "shop" is the normal cart; every other model replaces "add to cart" with the flow that fits (see docs/modules/models.md).
export type ModelKey = "shop" | "route" | "stay" | "slots" | "tickets" | "quotes" | "listings" | "portfolio";
export type OfferKind = "route" | "room" | "service" | "event" | "quote" | "listing";

export type ModelMeta = {
  key: ModelKey; label: string; blurb: string; kind: OfferKind | null;
  offerNoun: string; addLabel: string; cta: string; unit: string; examples: string;
  hasSlots: boolean; // materialised departures / sessions (route, tickets)
};

export const MODELS: ModelMeta[] = [
  { key: "shop", label: "Online shop", blurb: "Products, cart and checkout.", kind: null, offerNoun: "product", addLabel: "Add product", cta: "Add to cart", unit: "", examples: "Fashion, food, electronics, any physical or digital product", hasSlots: false },
  { key: "route", label: "Travel & transport", blurb: "Routes, departures, seats and fares: flights, buses, trains, ferries, charters, cabs, couriers.", kind: "route", offerNoun: "route", addLabel: "Add a route", cta: "Book seats", unit: "per seat", examples: "Travel agency, bus operator, charter, ferry, cab fleet", hasSlots: true },
  { key: "stay", label: "Hotels, rentals & venues", blurb: "Rooms and halls on a date calendar with check-in/out, minimum stay and seasonal prices.", kind: "room", offerNoun: "room or space", addLabel: "Add a room / space", cta: "Check availability", unit: "per night", examples: "Hotel, homestay, banquet hall, car or equipment rental, coworking", hasSlots: false },
  { key: "slots", label: "Appointments & classes", blurb: "Time slots by service: duration, weekly hours, how many can book at once.", kind: "service", offerNoun: "service", addLabel: "Add a service", cta: "Book a slot", unit: "per session", examples: "Clinic, salon, tutor, studio, consultant, sports turf", hasSlots: false },
  { key: "tickets", label: "Events & tickets", blurb: "Dated events or timed entry with ticket tiers, capacity caps and a code to scan at the gate.", kind: "event", offerNoun: "event or pass", addLabel: "Add an event", cta: "Get tickets", unit: "per ticket", examples: "Concerts, workshops, museums, theme parks, passes", hasSlots: true },
  { key: "quotes", label: "Quotes & bulk orders", blurb: "No fixed price: customers send specs, you reply with a quote they can accept.", kind: "quote", offerNoun: "service or product line", addLabel: "Add a service line", cta: "Request a quote", unit: "on quote", examples: "Freight, printing, packaging, manufacturing, event production", hasSlots: false },
  { key: "listings", label: "Listings & enquiries", blurb: "Properties, courses, destinations or catalogue items people research, shortlist and enquire about.", kind: "listing", offerNoun: "listing", addLabel: "Add a listing", cta: "Enquire", unit: "", examples: "Real estate, colleges and courses, tour packages, trade catalogue", hasSlots: false },
  { key: "portfolio", label: "Portfolio & resume", blurb: "A personal or company page with work, skills and a printable resume.", kind: null, offerNoun: "portfolio", addLabel: "", cta: "Contact", unit: "", examples: "Freelancers, designers, job seekers, studios", hasSlots: false },
];
export const MODEL_BY_KEY = Object.fromEntries(MODELS.map((m) => [m.key, m])) as Record<ModelKey, ModelMeta>;
export const isModel = (v: string): v is ModelKey => v in MODEL_BY_KEY;
export const KIND_MODEL: Record<OfferKind, ModelKey> = { route: "route", room: "stay", service: "slots", event: "tickets", quote: "quotes", listing: "listings" };

export const ROUTE_MODES = ["flight", "bus", "train", "ferry", "charter", "cab", "courier"] as const;
export const DEFAULT_TIERS: Record<string, string[]> = {
  flight: ["Economy", "Premium", "Business"], bus: ["Seater", "Sleeper", "AC Sleeper"], train: ["Sleeper", "3A", "2A", "1A"],
  ferry: ["Deck", "Cabin"], charter: ["Whole vehicle"], cab: ["Sedan", "SUV"], courier: ["Standard", "Express"],
};
export const STATUS_LABEL: Record<string, string> = {
  requested: "Requested", confirmed: "Confirmed", checked_in: "Checked in", completed: "Completed", cancelled: "Cancelled",
  quoted: "Quote sent", accepted: "Quote accepted", declined: "Declined",
};
export const STATUS_TONE: Record<string, "warn" | "ok" | "brand" | "muted" | "sale"> = {
  requested: "warn", confirmed: "ok", checked_in: "brand", completed: "muted", cancelled: "sale", quoted: "brand", accepted: "ok", declined: "sale",
};
/** Statuses that hold seats / rooms / tickets. */
export const HOLDING = ["requested", "confirmed", "checked_in", "accepted"] as const;

export type OfferData = {
  mode?: string; carrier?: string; tiers?: string[]; amenities?: string[]; policies?: string;
  seasons?: { from: string; to: string; price: number }[]; min_stay?: number; max_guests?: number; checkin?: string; checkout?: string;
  hours?: Record<string, [string, string] | null>; gap_min?: number; lead_hours?: number;
  deposit_pct?: number; fields?: string[]; extra?: string; auto_confirm?: boolean;
};
export const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export const DAY_LABEL: Record<string, string> = { sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday" };
