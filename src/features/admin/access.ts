import "server-only";
import { requireRole, type Session } from "@/lib/session";

/**
 * ADMIN PERMISSION CONTRACT — every admin page and admin server action calls this.
 *   page:   `await requirePermission("leads", "view")`      action: `await requirePermission("leads", "edit")`
 * Module keys are the strings in ADMIN_MODULES (the staff-role editor lists exactly these). A new admin feature adds its key here.
 * The real implementation (staff roles, per-module view/edit/delete/export, owner/super-admin, audit log) is built by workstream RB
 * behind these same signatures — callers never change. Until then every signed-in admin passes.
 */
export type Action = "view" | "edit" | "delete" | "export";
export type ModuleDef = { key: string; label: string; group: string };

export const ADMIN_MODULES: ModuleDef[] = [
  { key: "dashboard", label: "Dashboard & insights", group: "Overview" },
  { key: "users360", label: "User 360 / support console", group: "People" },
  { key: "entrepreneurs", label: "Entrepreneurs", group: "People" },
  { key: "customers", label: "Customers", group: "People" },
  { key: "sellers", label: "Sellers (B2B / retail)", group: "People" },
  { key: "network", label: "MLM network & franchise", group: "People" },
  { key: "pros", label: "Professional partners (CA, lawyer, documenter…)", group: "People" },
  { key: "staff", label: "Staff, roles & permissions", group: "People" },
  { key: "orders", label: "Orders & returns", group: "Commerce" },
  { key: "products", label: "Products, categories & inventory", group: "Commerce" },
  { key: "plans", label: "Plans, trials & billing", group: "Commerce" },
  { key: "finance", label: "Books: billing, returns, ITR, balance sheet", group: "Commerce" },
  { key: "leads", label: "Leads & enquiries", group: "Growth" },
  { key: "documents", label: "Documentation management", group: "Growth" },
  { key: "keywords", label: "Keyword management", group: "Growth" },
  { key: "ads", label: "Advertising management", group: "Growth" },
  { key: "seo", label: "SEO & content", group: "Growth" },
  { key: "academy", label: "Degrees, courses & webinars", group: "Content" },
  { key: "tutorials", label: "Tutorials & guides", group: "Content" },
  { key: "ventures", label: "Future ventures & modern business systems", group: "Content" },
  { key: "support", label: "Live chat, callbacks & requests", group: "Support" },
  { key: "messages", label: "Messages & notifications", group: "Support" },
  { key: "market", label: "Sky market chart & trading insight", group: "Insight" },
  { key: "automation", label: "Automation, AI & webhooks", group: "System" },
  { key: "settings", label: "Settings & feature switches", group: "System" },
  { key: "audit", label: "Audit log", group: "System" },
];

export async function can(_module: string, _action: Action = "view"): Promise<boolean> {
  return true;
}

export async function requirePermission(_module: string, _action: Action = "view"): Promise<Session> {
  return requireRole("admin", "/admin");
}
