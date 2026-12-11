import "server-only";
import { query } from "@/lib/db";
import { cannedReplies } from "@/features/support/server";
import { ordersPane, overviewStats, listNotes } from "../tabs";
import type { Candidate } from "../queries";
import type { Cell, Stat } from "../types";

export type OpenItem = { kind: string; id: number; title: string; status: string; at: string; href: string };
export type DeskCard = { stats: Stat[]; orders: Record<string, Cell>[]; open: OpenItem[]; notes: { body: string; kind: string; staff: string; pinned: boolean }[]; canned: { id: number; title: string; body: string }[] };

export async function deskCard(c: Candidate): Promise<DeskCard> {
  const [stats, orders, notes, canned, chats, reqs, cbs] = await Promise.all([
    overviewStats(c.role, c.id),
    ordersPane(c.role, c.id).catch(() => null),
    listNotes(c.role, c.id),
    cannedReplies(),
    query<{ id: number; topic: string; status: string; created_at: string }>("SELECT id, topic, status, created_at FROM sky_chat_threads WHERE member_role = ? AND member_id = ? AND status <> 'closed' ORDER BY id DESC LIMIT 5", [c.role, c.id]).catch(() => []),
    query<{ id: number; topic: string; kind: string; status: string; created_at: string }>("SELECT id, topic, kind, status, created_at FROM sky_requests WHERE requester_role = ? AND requester_id = ? AND status NOT IN ('done','cancelled') ORDER BY id DESC LIMIT 5", [c.role, c.id]).catch(() => []),
    query<{ id: number; topic: string; status: string; created_at: string }>("SELECT id, topic, status, created_at FROM sky_callback_requests WHERE member_role = ? AND member_id = ? AND status <> 'closed' ORDER BY id DESC LIMIT 5", [c.role, c.id]).catch(() => []),
  ]);
  const open: OpenItem[] = [
    ...chats.map((x) => ({ kind: "Live chat", id: x.id, title: x.topic, status: x.status, at: x.created_at, href: `/admin/support?thread=${x.id}` })),
    ...reqs.map((x) => ({ kind: x.kind === "callback" ? "Call-back" : "Request", id: x.id, title: x.topic, status: x.status.replace("_", " "), at: x.created_at, href: `/admin/support?view=requests` })),
    ...cbs.map((x) => ({ kind: "Call-back", id: x.id, title: x.topic, status: x.status, at: x.created_at, href: `/admin/support?view=callbacks` })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1));
  return {
    stats, orders: orders?.sections[0]?.rows.slice(0, 5) ?? [], open, canned,
    notes: notes.filter((n) => n.kind === "note").slice(0, 3).map((n) => ({ body: n.body, kind: n.kind, staff: n.staff_name, pinned: n.pinned })),
  };
}
