// Programs = the account types a person can belong to. A person is in ONE program at a time (docs/modules/programs.md).
// Pure module (no server-only): used by server code and client components.
import type { PublicRole } from "@/features/auth/userTypes";

export const PROGRAM_ROLES: PublicRole[] = ["customer", "entrepreneur", "vendor", "retailer", "network", "franchise"];
/** How long a program's data is kept after leaving it. */
export const KEEP_DAYS = 15;

export const PROGRAM_LABEL: Record<PublicRole, string> = {
  customer: "Shopper",
  entrepreneur: "Business (Business Engine)",
  vendor: "B2B seller",
  retailer: "Retail seller",
  network: "Network (MLM)",
  franchise: "Franchise & distribution",
  pro: "Professional partner",
};

export const PROGRAM_BLURB: Record<PublicRole, string> = {
  customer: "Buy products, track orders and book experts.",
  entrepreneur: "Turn your idea into a business with a storefront, documents and a launch team.",
  vendor: "Sell in bulk to businesses and network members restocking in MOQ quantities.",
  retailer: "List retail products for shoppers across India.",
  network: "Grow an upside-down network, earn 1:1 matching income on every product.",
  franchise: "Open a Sky Brand franchise or distribute our products in your area.",
  pro: "Take on clients as a CA, lawyer, documenter or accountant.",
};

/** Where each program's home is after sign-in. */
export const PROGRAM_HOME: Record<PublicRole, string> = {
  customer: "/account",
  entrepreneur: "/engine",
  vendor: "/seller",
  retailer: "/seller",
  network: "/network",
  franchise: "/franchise",
  pro: "/pro",
};

export const isProgramRole = (v: unknown): v is PublicRole => PROGRAM_ROLES.includes(v as PublicRole);

/** Lower-case email, trimmed. */
export const normEmail = (e: string | null | undefined) => String(e ?? "").trim().toLowerCase();
/** Last 10 digits of a phone number ("" when there are fewer than 8 digits). */
export function phoneKey(p: string | null | undefined): string {
  const d = String(p ?? "").replace(/\D/g, "");
  return d.length >= 8 ? d.slice(-10) : "";
}
export const personKey = (email: string | null | undefined, phone?: string | null) => normEmail(email) || (phoneKey(phone) ? `tel:${phoneKey(phone)}` : "");

/** Message shown wherever we meet someone who already has a program. */
export const alreadyRegistered = (role: PublicRole) => `You're already registered with the ${PROGRAM_LABEL[role]} program — please log in to continue.`;
