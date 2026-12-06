import type { Role } from "@/lib/session";

// ONE source of truth for "who may see whose phone / email / WhatsApp / social links" (docs/modules/privacy.md).
// Pure (no DB) so it can be used in server and client code. Anything that renders another account's contact details
// must ask contactAccess() / canSeeContact() first — and the only way two businesses talk is the recorded chat.

/** Every kind of business account on Sky. Business ↔ business never exchange contact details. */
export const BUSINESS_ROLES: readonly Role[] = ["entrepreneur", "vendor", "retailer", "network", "franchise"];
export const isBusinessRole = (r: string | null | undefined): r is Role => !!r && (BUSINESS_ROLES as readonly string[]).includes(r);

export type Viewer = { role: Role | null; id: number | null }; // role null = anonymous visitor
export type Target = { role: Role; id: number };
export type Purpose = "profile" | "directory" | "storefront" | "supply" | "lead" | "expert" | "team" | "order" | "invoice";

/** full = show it · urgent = only through the logged "URGENT call" flow · none = never. */
export type Access = "full" | "urgent" | "none";

export type ContactCtx = {
  /** The target's own choice (sky_privacy_prefs.public_contact): show their number on their public storefront to non-business visitors. */
  publicContact?: boolean;
  /** MLM: viewer is the target's sponsor AND the target allows it (sky_privacy_prefs.allow_downline_contact / show_phone). */
  downlineOk?: boolean;
  /** The target switched urgent calls off. */
  urgentOff?: boolean;
};

export function contactAccess(viewer: Viewer, target: Target, purpose: Purpose, ctx: ContactCtx = {}): Access {
  if (viewer.role === "admin") return "full"; // Sky staff see everything
  if (viewer.role && viewer.role === target.role && viewer.id === target.id) return "full"; // your own details
  if (purpose === "invoice") return "full"; // an invoice shows the issuing business's own details — the owner's choice
  if (purpose === "team") return ctx.downlineOk && isBusinessRole(viewer.role) ? "full" : "none"; // sponsor → own downline only
  if (purpose === "expert") return "none"; // consultants are booked through Sky staff, never directly
  if (isBusinessRole(viewer.role)) return "none"; // business ↔ business: chat only
  if (!isBusinessRole(target.role)) return "none";
  if (ctx.publicContact && purpose === "storefront") return "full"; // owner opted in; customers + anonymous visitors only
  if (viewer.role === "customer" && !ctx.urgentOff) return "urgent";
  return "none"; // anonymous visitors never see numbers
}

export const canSeeContact = (viewer: Viewer, target: Target, purpose: Purpose, ctx?: ContactCtx) => contactAccess(viewer, target, purpose, ctx) === "full";

/** "98765 43210" → "•••••• ••10". */
export function maskPhone(p: string | null | undefined): string {
  const d = String(p ?? "").replace(/\D/g, "");
  return d ? `•••••• ••${d.slice(-2)}` : "";
}

/** "meera@halodecor.in" → "m•••@h•••.in". */
export function maskEmail(e: string | null | undefined): string {
  const m = /^([^@]+)@([^@]+?)(\.[^.@]+)?$/.exec(String(e ?? ""));
  return m ? `${m[1]![0]}•••@${m[2]![0]}•••${m[3] ?? ""}` : "";
}
