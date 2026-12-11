import "server-only";
import { exec, one, query } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { FUNDING_PATH, FUNDING_ROLES, type FundingRole, type Prefill } from "./types";
import { notifyLoanUpdate } from "@/features/notifications/events";

// Shared plumbing for the member and Lender-desk actions: who the member is, the audit trail, and panel notifications.

export type FundingMember = { role: FundingRole; id: number; name: string; email: string; prefill: Prefill };

/** The signed-in member of any funding-enabled panel (entrepreneur, B2B / retail seller, network, franchise). */
export async function getFundingMember(): Promise<FundingMember> {
  const s = await requireRole([...FUNDING_ROLES]);
  const role = s.role as FundingRole;
  let r: { name?: string | null; phone?: string | null; email?: string | null; business?: string | null; city?: string | null; years?: string | null } | null = null;
  if (role === "entrepreneur") {
    r = await one("SELECT name, mobile AS phone, email, business_name AS business, business_city AS city, CAST(years_in_business AS CHAR) AS years FROM eb_vendor_list WHERE id = ?", [s.uid]);
  } else if (role === "vendor") {
    r = await one("SELECT shop_owner AS name, contact AS phone, email, shop_name AS business, NULL AS city, NULL AS years FROM vendor_list WHERE id = ?", [s.uid]);
  } else if (role === "retailer") {
    r = await one("SELECT name, mobile AS phone, email, company_name AS business, NULL AS city, NULL AS years FROM b_vendor_list WHERE id = ?", [s.uid]);
  } else if (role === "network") {
    r = await one("SELECT name, mobile AS phone, email, NULL AS business, city, NULL AS years FROM m_vendor_list WHERE id = ?", [s.uid]);
  } else {
    r = await one("SELECT name, mobile AS phone, email, franchise_name AS business, outlet_city AS city, NULL AS years FROM f_distributor_list WHERE id = ?", [s.uid]);
  }
  const name = r?.name || s.name;
  const email = r?.email || s.email;
  return {
    role,
    id: s.uid,
    name,
    email,
    prefill: {
      name,
      phone: String(r?.phone ?? "").replace(/\D/g, "").slice(-10),
      email,
      business: r?.business ?? "",
      city: r?.city ?? "",
      years: r?.years && Number(r.years) > 0 ? String(Number(r.years)) : "",
    },
  };
}

export async function logEvent(appId: number, actor: "member" | "staff" | "system", actorName: string | null, event: string, detail?: string | null, memberVisible = true) {
  await exec("INSERT INTO sky_loan_events (application_id, actor, actor_name, event, detail, member_visible) VALUES (?, ?, ?, ?, ?, ?)", [
    appId,
    actor,
    actorName ? actorName.slice(0, 120) : null,
    event.slice(0, 60),
    detail ? detail.slice(0, 500) : null,
    memberVisible ? 1 : 0,
  ]);
}

/**
 * Tell the member in their own panel: entrepreneurs get a message from the Sky team in their Engine inbox,
 * sellers get a Seller Hub notification (bell). Network / franchise panels have no inbox, so for them
 * the Funding page's own message box (with unread badge) is the notification.
 */
export async function notifyMember(role: string, id: number, title: string, body?: string) {
  try {
    if (role === "entrepreneur") {
      await exec("INSERT INTO eb_messages (user_id, sender, body) VALUES (?, 'team', ?)", [id, `${title}${body ? ` — ${body}` : ""}`.slice(0, 1900)]);
    } else if (role === "vendor" || role === "retailer") {
      await exec("INSERT INTO seller_notifications (seller_role, seller_id, kind, title, body, link) VALUES (?, ?, 'funding', ?, ?, ?)", [
        role,
        id,
        title.slice(0, 200),
        body ?? null,
        FUNDING_PATH[role],
      ]);
    }
    await notifyLoanUpdate(role, id, title.replace(/^Funding( update)?:\s*/i, ""), body ?? "", FUNDING_PATH[role as FundingRole] ?? "");
  } catch (e) {
    console.error("[funding] notifyMember", e);
  }
}

export async function unreadFor(role: string, id: number): Promise<number> {
  const rows = await query<{ n: number }>(
    `SELECT COUNT(*) AS n FROM sky_loan_messages m JOIN sky_loan_applications a ON a.id = m.application_id
     WHERE a.member_role = ? AND a.member_id = ? AND m.sender <> 'member' AND m.member_read_at IS NULL`,
    [role, id],
  );
  return Number(rows[0]?.n ?? 0);
}
