import "server-only";
import { redirect } from "next/navigation";
import { getSession, requireRole } from "@/lib/session";
import { one } from "@/lib/db";
import { getEntrepreneur } from "@/features/accounts/entrepreneurs";
import { flag } from "@/features/admin/flags";
import { can, requirePermission } from "@/features/admin/access";
import { planRank } from "@/features/home/planRank";
import { getConfigNumber } from "./config";
import type { Owner } from "./types";

/** Who is looking at / changing the books, and what they may do. */
export type BooksAccess = {
  owner: Owner;
  actor: { role: string; id: number; name: string; tag: string };
  /** false → show the upgrade / coming-soon screen, never real data. */
  allowed: boolean;
  lockedWhy?: "plan" | "flag" | "inactive";
  plan: string;
  planLabel: string;
  planPrice: number;
  cap: number;
  name: string;
  isStaff: boolean;
  perms: { edit: boolean; delete: boolean; export: boolean };
};
export type BooksNeed = "view" | "edit" | "delete" | "export";

export class BooksAuthError extends Error {}

/** Plan price rule: books come with Business Engine plans priced at or below the ceiling (₹8,999 → Spark … Summit). */
export async function planEligibility(plan: string): Promise<{ ok: boolean; price: number; label: string; cap: number }> {
  const cap = await getConfigNumber("max_plan_price", 8999);
  const p = await one<{ plan_name: string; plan_price: number; contact_only: number | null }>(
    `SELECT s.plan_name, s.plan_price, d.contact_only FROM subscription_plans s LEFT JOIN sky_plan_details d ON d.plan_id = s.plan_id
     WHERE s.plan_id = ? AND s.plan_type = 'eb_vendor' AND s.is_active = 1 LIMIT 1`,
    [String(plan).slice(0, 50)],
  ).catch(() => null);
  if (!p) return { ok: planRank(plan) >= 1 && planRank(plan) <= 4, price: 0, label: plan, cap };
  const price = Number(p.plan_price) || 0;
  const ok = !p.contact_only && price <= cap && planRank(plan) >= 1;
  return { ok, price, label: p.plan_name, cap };
}

async function memberAccess(uid: number): Promise<BooksAccess> {
  const me = await getEntrepreneur(uid);
  if (!me || !me.is_active) redirect("/login?as=business");
  const el = await planEligibility(me.subscription_plan);
  const on = await flag("books_member", true);
  return {
    owner: { role: "entrepreneur", id: me.id },
    actor: { role: "entrepreneur", id: me.id, name: me.name, tag: `entrepreneur:${me.id}` },
    allowed: el.ok && on,
    lockedWhy: !on ? "flag" : !el.ok ? "plan" : undefined,
    plan: me.subscription_plan,
    planLabel: el.label,
    planPrice: el.price,
    cap: el.cap,
    name: me.business_name || me.name,
    isStaff: false,
    perms: { edit: true, delete: true, export: true },
  };
}

/** Engine pages: the signed-in entrepreneur + whether their plan (≤ the price ceiling) unlocks books. */
export async function engineBooks(nextPath = "/engine/books"): Promise<BooksAccess> {
  const s = await requireRole("entrepreneur", nextPath);
  return memberAccess(s.uid);
}

/** Admin pages: Sky Brand's own books, owner = ('admin', 0). Needs the finance permission. */
export async function adminBooks(need: BooksNeed = "view"): Promise<BooksAccess> {
  const s = await requirePermission("finance", need);
  const [edit, del, exp] = await Promise.all([can("finance", "edit"), can("finance", "delete"), can("finance", "export")]);
  return {
    owner: { role: "admin", id: 0 },
    actor: { role: "admin", id: s.uid, name: s.name, tag: `admin:${s.uid}` },
    allowed: true,
    plan: "empire",
    planLabel: "Sky Brand",
    planPrice: 0,
    cap: 0,
    name: "Sky Brand",
    isStaff: true,
    perms: { edit, delete: del, export: exp },
  };
}

/** Server actions: derive the owner from the session (never from the request). Redirects staff without permission; throws for entrepreneurs who are not eligible. */
export async function resolveBooks(need: BooksNeed = "edit"): Promise<BooksAccess> {
  const s = await getSession();
  if (!s) throw new BooksAuthError("Please sign in again.");
  if (s.role === "admin") return adminBooks(need);
  if (s.role === "entrepreneur") {
    const a = await memberAccess(s.uid);
    if (!a.allowed) throw new BooksAuthError(a.lockedWhy === "flag" ? "Books are switched off for now." : "Books come with Business Engine plans up to Summit.");
    return a;
  }
  throw new BooksAuthError("Books aren't available for this account.");
}

/** Route handlers (exports, files): same as resolveBooks but returns null instead of redirecting. */
export async function booksContext(need: BooksNeed = "view"): Promise<BooksAccess | null> {
  const s = await getSession();
  if (!s) return null;
  if (s.role === "admin") {
    if (!(await can("finance", need))) return null;
    const [edit, del, exp] = await Promise.all([can("finance", "edit"), can("finance", "delete"), can("finance", "export")]);
    return { owner: { role: "admin", id: 0 }, actor: { role: "admin", id: s.uid, name: s.name, tag: `admin:${s.uid}` }, allowed: true, plan: "empire", planLabel: "Sky Brand", planPrice: 0, cap: 0, name: "Sky Brand", isStaff: true, perms: { edit, delete: del, export: exp } };
  }
  if (s.role === "entrepreneur") {
    const me = await getEntrepreneur(s.uid);
    if (!me || !me.is_active) return null;
    const el = await planEligibility(me.subscription_plan);
    if (!el.ok || !(await flag("books_member", true))) return null;
    return { owner: { role: "entrepreneur", id: me.id }, actor: { role: "entrepreneur", id: me.id, name: me.name, tag: `entrepreneur:${me.id}` }, allowed: true, plan: me.subscription_plan, planLabel: el.label, planPrice: el.price, cap: el.cap, name: me.business_name || me.name, isStaff: false, perms: { edit: true, delete: true, export: true } };
  }
  return null;
}
