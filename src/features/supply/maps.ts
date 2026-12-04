import type { StoreRow } from "./types";

/** Google Maps link for a store (coordinates when known, otherwise the address). Safe in server and client code. */
export const mapsUrl = (s: Pick<StoreRow, "name" | "address_line" | "city" | "pincode" | "lat" | "lng">) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.lat !== null && s.lng !== null ? `${s.lat},${s.lng}` : `${s.name}, ${s.address_line}, ${s.city} ${s.pincode}`)}`;
