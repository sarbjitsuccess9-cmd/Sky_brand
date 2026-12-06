"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, BellOff, Ban, FileText, Flag, Loader2, MoreVertical, Paperclip, Send, ShieldCheck, X } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import { timeAgo } from "@/lib/format";
import { redactContacts, SAFETY_NOTICE } from "@/features/privacy/redact";
import { themeFor, type Host } from "@/features/supply/components/theme";
import { blockThreadAction, muteThreadAction, pollThreadAction, reportThreadAction, sendMessageAction } from "../actions";
import type { ChatMessage, PollResult } from "../types";

// One conversation: polls the DB every 4 s (no websockets), shows typing + "Seen", attachments, mute / block / report.
export function ChatPanel({ threadId, host = "engine", onBack, onChanged, className }: { threadId: number; host?: Host; onBack?: () => void; onChanged?: () => void; className?: string }) {
  const t = themeFor(host);
  const { toast } = useToast();
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [info, setInfo] = useState<PollResult["thread"]>();
  const [seen, setSeen] = useState(0);
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [report, setReport] = useState(false);
  const [reason, setReason] = useState("");
  const lastId = useRef(0);
  const typedAt = useRef(0);
  const end = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const poll = useCallback(
    async (isTyping = false) => {
      const r = await pollThreadAction(threadId, lastId.current, isTyping);
      if (!r.ok) return;
      if (r.messages.length) {
        lastId.current = Math.max(lastId.current, ...r.messages.map((m) => m.id));
        setMsgs((cur) => {
          const have = new Set(cur.map((m) => m.id));
          return [...cur, ...r.messages.filter((m) => !have.has(m.id))];
        });
        onChanged?.();
      }
      setSeen(r.seenUpTo);
      setTyping(r.typing);
      setInfo(r.thread);
    },
    [threadId, onChanged],
  );

  useEffect(() => {
    lastId.current = 0;
    setMsgs([]);
    setNotice(null);
    void poll();
    const timer = setInterval(() => {
      if (!document.hidden) void poll();
    }, 4000);
    return () => clearInterval(timer);
  }, [threadId, poll]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [msgs.length, typing]);

  const onType = (v: string) => {
    setText(v);
    if (Date.now() - typedAt.current > 3000 && v) {
      typedAt.current = Date.now();
      void poll(true);
    }
  };

  const send = async () => {
    if ((!text.trim() && !files.length) || sending) return;
    setSending(true);
    const fd = new FormData();
    fd.set("threadId", String(threadId));
    fd.set("body", text);
    files.forEach((f) => fd.append("files", f));
    const r = await sendMessageAction(fd);
    setSending(false);
    if (!r.ok) return toast({ kind: "error", title: "Couldn't send", body: r.error });
    setText("");
    setFiles([]);
    if (fileRef.current) fileRef.current.value = "";
    setNotice(r.notice ?? null);
    await poll();
  };

  const act = async (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) => {
    setMenu(false);
    const r = await fn();
    toast({ kind: r.ok ? "success" : "error", title: r.ok ? (r.message ?? "Done") : "Couldn't do that", body: r.ok ? undefined : r.error });
    if (r.ok) {
      await poll();
      onChanged?.();
    }
  };

  const willHide = text ? redactContacts(text).redacted : false;
  const lastMine = [...msgs].reverse().find((m) => m.mine)?.id;
  const blocked = info?.iBlocked;

  return (
    <div className={cn("flex min-h-0 flex-col", t.strong, className)}>
      <header className={cn("flex items-center gap-2 border-b px-3 py-2.5", t.line)}>
        {onBack && (
          <button type="button" onClick={onBack} className="grid size-10 place-items-center rounded-full md:hidden" aria-label="Back to conversations">
            <ArrowLeft className="size-5" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold">{info?.other.name ?? "Conversation"}</p>
          <p className={cn("truncate text-[12px]", t.muted)}>
            {typing ? "typing…" : [info?.label, info?.other.city].filter(Boolean).join(" · ") || "Recorded on Sky"}
          </p>
        </div>
        <div className="relative">
          <button type="button" onClick={() => setMenu((v) => !v)} className="grid size-10 place-items-center rounded-full" aria-label="Conversation options">
            <MoreVertical className="size-5" />
          </button>
          {menu && (
            <div className={cn("absolute right-0 top-11 z-20 w-52 overflow-hidden rounded-2xl border p-1 shadow-lift", t.card, t.line)}>
              <button type="button" className="flex h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left text-[13.5px] hover:bg-black/5" onClick={() => act(() => muteThreadAction(threadId, !info?.muted))}>
                <BellOff className="size-4" /> {info?.muted ? "Unmute" : "Mute notifications"}
              </button>
              <button type="button" className="flex h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left text-[13.5px] hover:bg-black/5" onClick={() => { setMenu(false); setReport(true); }}>
                <Flag className="size-4" /> Report
              </button>
              <button type="button" className="flex h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left text-[13.5px] text-sale hover:bg-black/5" onClick={() => act(() => blockThreadAction(threadId, !blocked))}>
                <Ban className="size-4" /> {blocked ? "Unblock" : "Block"}
              </button>
            </div>
          )}
        </div>
      </header>

      <div className={cn("flex items-center gap-2 px-4 py-2 text-[12px]", t.soft, t.muted)}>
        <ShieldCheck className="size-4 shrink-0" /> Chats on Sky are recorded for everyone&apos;s safety. Phone numbers and emails are hidden — talk here.
        {info?.staffJoined && <span className="ml-auto shrink-0 font-semibold">Sky team joined</span>}
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4" aria-live="polite">
        {msgs.length === 0 && <p className={cn("py-10 text-center text-[13.5px]", t.muted)}>Say hello — ask about prices, quantities, delivery or samples.</p>}
        {msgs.map((m) =>
          m.from === "staff" ? (
            <p key={m.id} className={cn("mx-auto max-w-[90%] rounded-xl px-3 py-1.5 text-center text-[12.5px]", t.soft, t.muted)}>
              <b>Sky team:</b> {m.body}
            </p>
          ) : (
            <div key={m.id} className={cn("flex", m.mine ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[84%] rounded-2xl px-3.5 py-2 text-[14px]", m.mine ? "bg-brand text-white" : t.soft)}>
                {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
                {m.attachments.map((a) =>
                  a.type.startsWith("image/") ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <a key={a.url} href={a.url} target="_blank" rel="noreferrer"><img src={a.url} alt={a.name} loading="lazy" className="mt-1 max-h-56 rounded-xl object-cover" /></a>
                  ) : (
                    <a key={a.url} href={a.url} target="_blank" rel="noreferrer" className="mt-1 flex items-center gap-2 rounded-xl bg-black/10 px-2.5 py-2 text-[13px] underline"><FileText className="size-4" /> {a.name}</a>
                  ),
                )}
                {m.hidden && <p className={cn("mt-1 text-[11px] italic", m.mine ? "text-white/80" : t.faint)}>Contact details were hidden</p>}
                <p className={cn("mt-0.5 text-[10.5px]", m.mine ? "text-white/70" : t.faint)}>
                  {timeAgo(m.created_at)}
                  {m.mine && m.id === lastMine && (seen >= m.id ? " · Seen ✓✓" : " · Sent ✓")}
                </p>
              </div>
            </div>
          ),
        )}
        {typing && <p className={cn("text-[12px]", t.faint)}>typing…</p>}
        <div ref={end} />
      </div>

      {notice && <p className="mx-3 mb-1 rounded-xl bg-gold/15 px-3 py-2 text-[12.5px] text-ink">{notice}</p>}
      {blocked ? (
        <p className={cn("border-t p-4 text-center text-[13px]", t.line, t.muted)}>You blocked this conversation.</p>
      ) : info?.closed ? (
        <p className={cn("border-t p-4 text-center text-[13px]", t.line, t.muted)}>This conversation is closed.</p>
      ) : (
        <form
          className={cn("border-t p-3 pb-safe", t.line)}
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          {willHide && <p className="mb-2 text-[12px] text-gold">{SAFETY_NOTICE}</p>}
          {files.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {files.map((f, i) => (
                <span key={i} className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px]", t.soft)}>
                  {f.name.slice(0, 24)}
                  <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label="Remove file"><X className="size-3.5" /></button>
                </span>
              ))}
            </div>
          )}
          <div className="flex items-end gap-2">
            <input ref={fileRef} type="file" multiple accept="image/*,application/pdf" hidden onChange={(e) => setFiles([...files, ...Array.from(e.target.files ?? [])].slice(0, 3))} />
            <button type="button" onClick={() => fileRef.current?.click()} className={cn(t.btnOut, "!size-11 !px-0")} aria-label="Attach a photo or PDF">
              <Paperclip className="size-4" />
            </button>
            <textarea
              value={text}
              onChange={(e) => onType(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(min-width: 768px)").matches) {
                  e.preventDefault();
                  void send();
                }
              }}
              rows={1}
              maxLength={2000}
              placeholder="Write a message…"
              aria-label="Message"
              className={cn(t.textarea, "max-h-32 min-h-11 resize-none")}
            />
            <button type="submit" disabled={sending || (!text.trim() && !files.length)} className={cn(t.btn, "!size-11 !px-0")} aria-label="Send">
              {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            </button>
          </div>
        </form>
      )}

      <Sheet open={report} onClose={() => setReport(false)} title="Report this conversation" side="bottom">
        <div className="space-y-3 p-5 pb-8">
          <p className="text-[14px] text-muted">Sky&apos;s team reads the full conversation and can step in.</p>
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={300} placeholder="What's wrong?" className="w-full rounded-xl border border-line bg-white px-3 py-2 text-[14px] outline-none focus:border-brand" />
          <button
            type="button"
            disabled={reason.trim().length < 5}
            className="inline-flex h-12 w-full items-center justify-center rounded-full bg-ink text-[14px] font-semibold text-white disabled:opacity-50"
            onClick={async () => {
              await act(() => reportThreadAction({ threadId, reason }));
              setReport(false);
              setReason("");
            }}
          >
            Send report
          </button>
        </div>
      </Sheet>
    </div>
  );
}
