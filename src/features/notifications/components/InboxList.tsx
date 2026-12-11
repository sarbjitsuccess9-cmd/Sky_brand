"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CheckCheck, Loader2, MessageSquare, LifeBuoy, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { timeAgo } from "@/lib/format";
import type { InboxEntry } from "../types";
import { fetchFeed, postRead } from "./notifClient";
import { topicMeta } from "./topicMeta";
import { inboxTheme, type InboxTone } from "./theme";

/** The unified Inbox list: notifications, recorded chats and support conversations in one timeline with filters. */
export function InboxList({ initial, tone, canLoadMore = false, emptyText }: { initial: InboxEntry[]; tone: InboxTone; canLoadMore?: boolean; emptyText?: string }) {
  const t = inboxTheme(tone);
  const [entries, setEntries] = useState(initial);
  const [topic, setTopic] = useState("all");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [q, setQ] = useState("");
  const [more, setMore] = useState(canLoadMore);
  const [busy, setBusy] = useState(false);

  const topics = useMemo(() => [...new Set(entries.map((e) => e.topic))], [entries]);
  const shown = entries.filter((e) => (topic === "all" || e.topic === topic) && (!unreadOnly || e.unread > 0) && (!q || `${e.title} ${e.body}`.toLowerCase().includes(q.toLowerCase())));
  const unread = entries.reduce((n, e) => n + (e.unread > 0 ? 1 : 0), 0);

  const readOne = async (e: InboxEntry) => {
    if (e.source !== "notification" || !e.notificationId || e.unread === 0) return;
    setEntries((p) => p.map((x) => (x.key === e.key ? { ...x, unread: 0 } : x)));
    await postRead({ ids: [e.notificationId] });
  };
  const readAll = async () => {
    setEntries((p) => p.map((x) => (x.source === "notification" ? { ...x, unread: 0 } : x)));
    await postRead({});
  };
  const older = async () => {
    const last = [...entries].filter((e) => e.source === "notification" && e.notificationId).sort((a, b) => (a.notificationId! < b.notificationId! ? -1 : 1))[0];
    if (!last?.notificationId) return;
    setBusy(true);
    const r = await fetchFeed({ before: last.notificationId, limit: 30, noThreads: true });
    setBusy(false);
    if (!r) return;
    setMore(r.hasMore);
    setEntries((p) => [
      ...p,
      ...r.items.map((n): InboxEntry => ({ key: `n${n.id}`, source: "notification", topic: n.topic, title: n.title, body: n.body, link: n.link, unread: n.read ? 0 : n.count, at: n.created_at, notificationId: n.id, important: n.important })),
    ].filter((e, i, a) => a.findIndex((x) => x.key === e.key) === i));
  };

  const hasNotes = entries.some((e) => e.source === "notification" && e.unread > 0);

  return (
    <div data-testid="inbox-list">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1 basis-48">
          <Search className={cn("pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2", t.faint)} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your inbox…" aria-label="Search your inbox" className={cn(t.input, "pl-9")} />
        </label>
        <button type="button" onClick={() => setUnreadOnly((v) => !v)} aria-pressed={unreadOnly} className={cn("h-9 rounded-full px-3.5 text-[13px] font-semibold transition", unreadOnly ? t.chipOn : t.chipOff)}>
          Unread{unread ? ` · ${unread}` : ""}
        </button>
        <button type="button" onClick={readAll} disabled={!hasNotes} className={cn(t.btnOut, "disabled:opacity-40")}>
          <CheckCheck className="size-4" /> Mark all read
        </button>
      </div>

      <div className="no-scrollbar -mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1" role="tablist" aria-label="Filter by topic">
        {["all", ...topics].map((tp) => (
          <button key={tp} type="button" role="tab" aria-selected={topic === tp} onClick={() => setTopic(tp)} className={cn("h-8 shrink-0 whitespace-nowrap rounded-full px-3 text-[12.5px] font-semibold transition", topic === tp ? t.chipOn : t.chipOff)}>
            {tp === "all" ? "Everything" : topicMeta(tp).label}
          </button>
        ))}
      </div>

      <div className={cn("overflow-hidden", t.card)}>
        {shown.length === 0 ? (
          <p className={cn("px-6 py-14 text-center text-[14px]", t.muted)}>{emptyText ?? (entries.length ? "Nothing matches those filters." : "Nothing yet. Order updates, messages and offers will appear here.")}</p>
        ) : (
          <ul>
            {shown.map((e) => {
              const m = topicMeta(e.topic);
              const Icon = e.source === "chat" ? MessageSquare : e.source === "support" ? LifeBuoy : m.icon;
              const row = (
                <>
                  <span className={cn("mt-0.5 grid size-10 shrink-0 place-items-center rounded-full", m.tint)}><Icon className="size-5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start gap-2">
                      <span className={cn("min-w-0 flex-1 text-[14.5px] leading-snug", t.strong, e.unread ? "font-bold" : "font-medium")}>{e.title}</span>
                      <span className={cn("shrink-0 text-[12px]", t.faint)} suppressHydrationWarning>{timeAgo(e.at)}</span>
                    </span>
                    {e.body && <span className={cn("mt-0.5 line-clamp-2 block text-[13.5px]", t.muted)}>{e.body}</span>}
                    <span className={cn("mt-1.5 flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-wide", t.faint)}>
                      {e.source === "chat" ? "Chat" : e.source === "support" ? "Support" : m.label}
                      {e.unread > 0 && <span className={cn("inline-flex items-center gap-1 normal-case tracking-normal", t.strong)}><span className={cn("size-2 rounded-full", t.dot)} />{e.source === "notification" ? "New" : `${e.unread} new`}</span>}
                    </span>
                  </span>
                </>
              );
              const cls = cn("flex gap-3.5 border-b px-4 py-3.5 transition last:border-b-0 sm:px-5", t.hair, t.row, e.unread > 0 && t.unreadRow);
              return (
                <li key={e.key}>
                  {e.link ? <Link href={e.link} onClick={() => void readOne(e)} className={cls}>{row}</Link> : <button type="button" onClick={() => void readOne(e)} className={cn(cls, "w-full text-left")}>{row}</button>}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {more && (
        <div className="mt-4 text-center">
          <button type="button" onClick={older} disabled={busy} className={t.btnOut}>
            {busy && <Loader2 className="size-4 animate-spin" />} Show older notifications
          </button>
        </div>
      )}
    </div>
  );
}
