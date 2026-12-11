import { getSession } from "@/lib/session";
import { unreadFor } from "../queries";
import { inboxPath } from "../types";
import { NotificationBell, type BellTone } from "./NotificationBell";

/**
 * Server wrapper for the shared bell: reads the session itself (so it works in ANY server layout/header with no props) and
 * renders nothing when nobody is signed in.
 *   <PanelBell tone="light" />      site header, Engine, franchise, Admin
 *   <PanelBell tone="dark" />       Network
 *   <PanelBell tone="seller" />     Seller Hub
 * Client shells that cannot import a server component use <NotificationBell inboxHref="…" /> directly.
 */
export async function PanelBell({ tone = "light", className }: { tone?: BellTone; className?: string }) {
  const s = await getSession();
  if (!s) return null;
  const unread = await unreadFor({ role: s.role, id: s.uid }).catch(() => 0);
  return <NotificationBell inboxHref={inboxPath(s.role)} tone={tone} initialUnread={unread} className={className} />;
}
