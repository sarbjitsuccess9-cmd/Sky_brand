"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BellOff, Inbox as InboxIcon, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { timeAgo } from "@/lib/format";
import { themeFor, type Host } from "@/features/supply/components/theme";
import { pollInboxAction } from "../actions";
import type { ThreadRow } from "../types";
import { ChatPanel } from "./ChatPanel";

// Inbox for any signed-in party: list (search, unread badges, mute icon) + the open conversation. Polls every 4 s.
export function Inbox({ initial, initialId, host = "engine", emptyHint }: { initial: ThreadRow[]; initialId?: number | null; host?: Host; emptyHint?: string }) {
  const t = themeFor(host);
  const [threads, setThreads] = useState(initial);
  const [active, setActive] = useState<number | null>(initialId ?? null);
  const [q, setQ] = useState("");
  const qRef = useRef(q);
  qRef.current = q;

  const refresh = useCallback(async () => {
    const r = await pollInboxAction(qRef.current);
    setThreads(r.threads);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 4000);
    return () => clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    const h = setTimeout(() => void refresh(), 250);
    return () => clearTimeout(h);
  }, [q, refresh]);

  const open = (id: number) => {
    setActive(id);
    const u = new URL(window.location.href);
    u.searchParams.set("t", String(id));
    window.history.replaceState(null, "", u);
  };

  return (
    <div className={cn("grid h-[calc(100dvh-13rem)] min-h-[480px] overflow-hidden md:grid-cols-[320px_1fr]", t.card)}>
      <div className={cn("flex min-h-0 flex-col border-r", t.line, active && "hidden md:flex")}>
        <div className={cn("border-b p-3", t.line)}>
          <label className="relative block">
            <Search className={cn("pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2", t.faint)} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people and messages" aria-label="Search conversations" className={cn(t.input, "pl-9")} />
          </label>
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {threads.length === 0 && (
            <li className={cn("grid place-items-center gap-2 p-10 text-center text-[13.5px]", t.muted)}>
              <InboxIcon className="size-7" />
              {q ? "No conversations match." : (emptyHint ?? "No messages yet. Start one from a business's page.")}
            </li>
          )}
          {threads.map((th) => (
            <li key={th.id}>
              <button type="button" onClick={() => open(th.id)} className={cn("flex w-full items-start gap-3 border-b px-4 py-3 text-left transition", t.line, th.id === active ? t.soft : "hover:bg-black/[.03]")}>
                <span className={cn("grid size-10 shrink-0 place-items-center rounded-full text-[14px] font-bold", t.accentBg)}>{th.other.name.slice(0, 1).toUpperCase()}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={cn("truncate text-[14px]", th.unread ? "font-extrabold" : "font-semibold")}>{th.other.name}</span>
                    <span className={cn("shrink-0 text-[11px]", t.faint)}>{th.lastAt ? timeAgo(th.lastAt) : ""}</span>
                  </span>
                  {th.label && <span className={cn("block truncate text-[11.5px]", t.accent)}>{th.label}</span>}
                  <span className={cn("block truncate text-[12.5px]", th.unread ? "font-semibold" : t.muted)}>{th.preview ?? "No messages yet"}</span>
                </span>
                {th.muted && <BellOff className={cn("mt-1 size-3.5 shrink-0", t.faint)} />}
                {th.unread > 0 && !th.muted && <span className="mt-1 grid min-w-5 shrink-0 place-items-center rounded-full bg-sale px-1.5 text-[11px] font-bold text-white">{th.unread}</span>}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className={cn("min-h-0", !active && "hidden md:grid md:place-items-center")}>
        {active ? (
          <ChatPanel key={active} threadId={active} host={host} onBack={() => setActive(null)} onChanged={refresh} className="h-full" />
        ) : (
          <p className={cn("text-[14px]", t.muted)}>Pick a conversation.</p>
        )}
      </div>
    </div>
  );
}
