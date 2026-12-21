import type { OfferData, OfferKind } from "./models";

export type Offer = {
  id: number; eb_vendor_id: number; kind: OfferKind; slug: string; title: string; summary: string | null; description: string | null;
  from_place: string | null; to_place: string | null; city: string | null; image: string | null; price_from: number | null; unit: string | null;
  capacity: number; duration_min: number | null; data: OfferData; status: "live" | "paused"; sort: number;
};
export type Slot = {
  id: number; offer_id: number; starts_at: string; ends_at: string | null; capacity: number; fares: Record<string, number>; ref: string | null;
  status: "open" | "closed" | "cancelled" | "delayed"; delay_min: number; note: string | null; booked: number;
};
export type Booking = {
  id: number; code: string; eb_vendor_id: number; offer_id: number; slot_id: number | null; kind: OfferKind; name: string; phone: string; email: string | null;
  qty: number; tier: string | null; date_from: string | null; date_to: string | null; starts_at: string | null; details: Record<string, unknown>;
  amount: number | null; status: string; seats: string | null; owner_note: string | null; quote_amount: number | null; quote_note: string | null;
  quote_until: string | null; checked_in_at: string | null; created_at: string;
};
export type BookingWith = Booking & { offer_title: string; offer_slug: string; from_place: string | null; to_place: string | null; slot_ref: string | null; slot_status: string | null; slot_starts: string | null };
