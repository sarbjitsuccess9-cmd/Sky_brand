"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Bell, BellRing, CheckCheck, Settings2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { timeAgo } from "@/lib/format";
import { CHANGED_EVENT, fetchCount, fetchFeed, postRead, type Feed } from "./notifClient";
import { topicMeta } from "./topicMeta";

/**
 * THE shared notification bell + inbox drawer — one component for every panel (site header, Engine, Seller Hub, Network, Franchise, Admin).
 * It is scoped to the signed-in member by the server (session cookie), so it only needs to know where the full inbox page is and which
 * header style to match:
 *   <NotificationBell inboxHref="/engine/notifications" tone="light" />
 * Polls the unread count every 30 s (only while the tab is visible), opens a drawer with topic filters, marks read on tap.
 */
export type BellTone = "light" | "dark" | "seller";
const BTN: Record<BellTone, string> = {
  light: "relative grid size-10 shrink-0 place-items-center rounded-full text-ink transition hover:bg-mist",
  dark: "relative grid size-10 shrink-0 place-items-center rounded-full text-white/80 transition hover:bg-white/10 hover:text-white",
  seller: "ph-btn ph-btn-ghost ph-btn-icon relative",
};

export function NotificationBell({ inboxHref, tone = "light", initialUnread = 0, className }: { inboxHref: string; tone?: BellTone; initialUnread?: number; className?: string }) {
  const pathname = usePathname();
  const [unread, setUnread] = useState(initialUnread);
  const [open, setOpen] = useState(false); // in the DOM
  const [vis, setVis] = useState(false); // slid in (lets the CSS transition run both ways)
  const [mounted, setMounted] = useState(false);
  const [dark, setDark] = useState(tone === "dark");
  const [feed, setFeed] = useState<Feed | null>(null);
  const [filter, setFilter] = useState<string>("all"); // all | unread | <topic>
  const [loading, setLoading] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => setMounted(true), []);

  // Unread count: now, every 30 s while visible, when the tab regains focus, and when another widget changed read-state.
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      if (document.hidden) return;
      const n = await fetchCount();
      if (alive && n !== null) setUnread(n);
    };
    void tick();
    const t = setInterval(tick, 30_000);
    const onVis = () => !document.hidden && void tick();
    const onChange = (e: Event) => {
      const n = (e as CustomEvent<{ unread?: number }>).detail?.unread;
      if (typeof n === "number") setUnread(n);
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener(CHANGED_EVENT, onChange);
    return () => {
      alive = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener(CHANGED_EVENT, onChange);
    };
  }, []);

  const load = useCallback(async (f: string) => {
    setLoading(true);
    const r = await fetchFeed({ topic: f !== "all" && f !== "unread" ? f : undefined, unread: f === "unread", limit: 20 });
    if (r) {
      setFeed(r);
      setUnread(r.unread);
    }
    setLoading(false);
  }, []);

  const openDrawer = () => {
    setDark(tone === "dark" || (tone === "seller" && !!document.getElementById("seller-root")?.classList.contains("dark")));
    setFilter("all");
    setOpen(true);
    requestAnimationFrame(() => requestAnimationFrame(() => setVis(true)));
    void load("all");
  };
  const close = useCallback(() => {
    setVis(false);
    setTimeout(() => setOpen(false), 250);
    btnRef.current?.focus();
  }, []);

  useEffect(() => {
    setVis(false);
    setOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, close]);

  const pick = (f: string) => {
    setFilter(f);
    void load(f);
  };
  const markOne = async (id: number) => {
    setFeed((p) => (p ? { ...p, items: p.items.map((i) => (i.id === id ? { ...i, read: true } : i)) } : p));
    setUnread((n) => Math.max(0, n - 1));
    await postRead({ ids: [id] });
  };
  const markAll = async () => {
    setFeed((p) => (p ? { ...p, items: p.items.map((i) => ({ ...i, read: true })), byTopic: {} } : p));
    setUnread(0);
    await postRead(filter !== "all" && filter !== "unread" ? { topic: filter } : {});
    void load(filter);
  };

  const chips = feed ? Object.entries(feed.byTopic).sort((a, b) => b[1] - a[1]).slice(0, 5) : [];
  const shown = feed?.items ?? [];

  const surface = dark ? "bg-[#0b1220] text-white border-white/10" : "bg-white text-ink border-line";
  const sub = dark ? "text-white/55" : "text-muted";
  const hair = dark ? "border-white/10" : "border-line";
  const hover = dark ? "hover:bg-white/5" : "hover:bg-mist";

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={openDrawer}
        className={cn(BTN[tone], className)}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-testid="notification-bell"
      >
        {unread > 0 ? <BellRing className="size-5" /> : <Bell className="size-5" />}
        {unread > 0 && (
          <span data-testid="notification-badge" className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-sale px-1 text-[9.5px] font-bold leading-none text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {mounted &&
        open &&
        createPortal(
          <div className="fixed inset-0 z-[80]">
            <div className={cn("absolute inset-0 bg-ink/40 backdrop-blur-[2px] transition-opacity duration-200 motion-reduce:transition-none", vis ? "opacity-100" : "opacity-0")} onClick={close} />
            <aside
              role="dialog"
              aria-modal="true"
              aria-label="Notifications"
              data-testid="notification-drawer"
              className={cn(
                "absolute inset-y-0 right-0 flex w-full max-w-[420px] flex-col border-l shadow-2xl transition-transform duration-300 ease-out motion-reduce:transition-none pt-safe pb-safe",
                surface,
                vis ? "translate-x-0" : "translate-x-full",
              )}
            >
              <div className={cn("flex items-center gap-2 border-b px-4 py-3", hair)}>
                <h2 className="font-display text-[17px] font-bold">Notifications</h2>
                {unread > 0 && <span className="rounded-full bg-sale px-2 py-0.5 text-[11px] font-bold text-white">{unread} new</span>}
                <div className="ml-auto flex items-center gap-1">
                  <button type="button" onClick={markAll} disabled={unread === 0} className={cn("inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold transition disabled:opacity-40", hover)}>
                    <CheckCheck className="size-4" /> <span className="hidden min-[380px]:inline">Mark all read</span>
                  </button>
                  <Link href={`${inboxHref}?tab=settings`} onClick={close} className={cn("grid size-8 place-items-center rounded-full transition", hover)} aria-label="Notification settings" title="Settings">
                    <Settings2 className="size-4" />
                  </Link>
                  <button ref={closeRef} type="button" onClick={close} className={cn("grid size-8 place-items-center rounded-full transition", hover)} aria-label="Close notifications">
                    <X className="size-4" />
                  </button>
                </div>
              </div>

              <div className={cn("no-scrollbar flex gap-1.5 overflow-x-auto border-b px-4 py-2.5", hair)} role="tablist" aria-label="Filter notifications">
                <Chip on={filter === "all"} dark={dark} onClick={() => pick("all")}>All</Chip>
                <Chip on={filter === "unread"} dark={dark} onClick={() => pick("unread")}>Unread</Chip>
                {chips.map(([t, n]) => (
                  <Chip key={t} on={filter === t} dark={dark} onClick={() => pick(t)}>{topicMeta(t).label} <span className="opacity-60">{n}</span></Chip>
                ))}
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {loading && !feed && <p className={cn("p-8 text-center text-[13px]", sub)}>Loading…</p>}
                {feed && shown.length === 0 && (
                  <div className="grid place-items-center gap-2 px-8 py-16 text-center">
                    <span className={cn("grid size-12 place-items-center rounded-full", dark ? "bg-white/10" : "bg-mist")}><Bell className="size-6 opacity-60" /></span>
                    <p className="font-semibold">{filter === "unread" ? "You're all caught up" : "Nothing here yet"}</p>
                    <p className={cn("text-[13px]", sub)}>{filter === "unread" ? "No unread notifications." : "Order updates, messages and offers will show up here."}</p>
                  </div>
                )}
                <ul>
                  {shown.map((n) => {
                    const m = topicMeta(n.topic);
                    const Icon = m.icon;
                    const body = (
                      <>
                        <span className={cn("mt-0.5 grid size-9 shrink-0 place-items-center rounded-full", m.tint)}><Icon className="size-[18px]" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-start gap-2">
                            <span className={cn("min-w-0 flex-1 text-[14px] leading-snug", n.read ? "font-medium" : "font-bold")}>{n.title}{n.count > 1 && <span className={cn("ml-1.5 rounded-full px-1.5 py-px text-[10.5px] font-bold", dark ? "bg-white/10" : "bg-mist")}>×{n.count}</span>}</span>
                            {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand" aria-label="Unread" />}
                          </span>
                          {n.body && <span className={cn("mt-0.5 line-clamp-2 block text-[13px]", sub)}>{n.body}</span>}
                          <span className={cn("mt-1 block text-[11.5px]", dark ? "text-white/40" : "text-faint")} suppressHydrationWarning>{timeAgo(n.created_at)} · {m.label}</span>
                        </span>
                      </>
                    );
                    const cls = cn("flex gap-3 border-b px-4 py-3 transition", hair, hover, !n.read && (dark ? "bg-white/[0.04]" : "bg-brand-50/50"));
                    return (
                      <li key={n.id}>
                        {n.link ? (
                          <Link href={n.link} onClick={() => { void markOne(n.id); close(); }} className={cls}>{body}</Link>
                        ) : (
                          <button type="button" onClick={() => void markOne(n.id)} className={cn(cls, "w-full text-left")}>{body}</button>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {feed?.hasMore && (
                  <Link href={inboxHref} onClick={close} className={cn("block px-4 py-3 text-center text-[13px] font-semibold", dark ? "text-glow" : "text-brand")}>See older notifications</Link>
                )}
              </div>

              <div className={cn("border-t p-3", hair)}>
                <Link href={inboxHref} onClick={close} data-testid="open-inbox" className={cn("flex h-11 w-full items-center justify-center rounded-full text-[14px] font-semibold transition", dark ? "bg-white text-ink hover:bg-white/90" : "bg-ink text-white hover:bg-ink/90")}>
                  Open your inbox
                </Link>
              </div>
            </aside>
          </div>,
          document.body,
        )}
    </>
  );
}

function Chip({ on, dark, onClick, children }: { on: boolean; dark: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={on}
      onClick={onClick}
      className={cn(
        "h-8 shrink-0 whitespace-nowrap rounded-full px-3 text-[12.5px] font-semibold transition",
        on ? (dark ? "bg-white text-ink" : "bg-ink text-white") : dark ? "bg-white/10 text-white/80 hover:bg-white/15" : "bg-mist text-ink/80 hover:bg-mist-2",
      )}
    >
      {children}
    </button>
  );
}
