"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send } from "lucide-react";
import { SuggestReply } from "@/features/automation/components/SuggestReply"; // AU
import { heartbeatAction, staffMarkReadAction, staffReplyAction, staffTypingAction } from "../actions";

/** Mounted once in the admin layout: tells the server "this staff member is here" every 20 s while a tab is open. */
export function StaffHeartbeat() {
  useEffect(() => {
    let stop = false;
    const beat = () => {
      if (!stop) void heartbeatAction().catch(() => {});
    };
    beat();
    const t = setInterval(beat, 20_000);
    const vis = () => document.visibilityState === "visible" && beat();
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("online", beat);
    return () => {
      stop = true;
      clearInterval(t);
      document.removeEventListener("visibilitychange", vis);
      window.removeEventListener("online", beat);
    };
  }, []);
  return null;
}

/** Re-renders the console's server data every few seconds (new chats, replies, typing) without losing what you're typing. */
export function ConsoleRefresher({ every = 4000 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && router.refresh(), every);
    return () => clearInterval(t);
  }, [router, every]);
  return null;
}

/** Marks a chat as read when staff have it open. */
export function MarkRead({ threadId, unread }: { threadId: number; unread: number }) {
  useEffect(() => {
    if (unread > 0) void staffMarkReadAction(threadId);
  }, [threadId, unread]);
  return null;
}

export function ReplyBox({ threadId, canned, locked, aiOff }: { threadId: number; canned: { id: number; title: string; body: string }[]; locked?: string; aiOff?: string | null }) {
  const [state, action, pending] = useActionState(staffReplyAction, undefined);
  const [text, setText] = useState("");
  const last = useRef(0);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (state?.ok) setText("");
  }, [state]);
  return (
    <form action={action} className="mt-3 space-y-2">
      <input type="hidden" name="thread_id" value={threadId} />
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Canned replies"
          value=""
          onChange={(e) => {
            const c = canned.find((x) => String(x.id) === e.target.value);
            if (c) {
              setText((t) => (t ? `${t}\n${c.body}` : c.body));
              ref.current?.focus();
            }
          }}
          className="h-9 rounded-lg border border-line bg-white px-2 text-[13px]"
        >
          <option value="">Canned reply…</option>
          {canned.map((c) => (
            <option key={c.id} value={c.id}>{c.title}</option>
          ))}
        </select>
        {aiOff !== undefined && <SuggestReply refId={threadId} off={aiOff} onUse={(t) => { setText(t); ref.current?.focus(); }} />}
        {locked && <span className="text-[12px] text-sale">{locked}</span>}
      </div>
      <div className="flex gap-2">
        <textarea
          ref={ref}
          name="body"
          rows={2}
          required
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (Date.now() - last.current > 2500) {
              last.current = Date.now();
              void staffTypingAction(threadId);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder="Reply… (Enter to send, Shift+Enter for a new line)"
          className="flex-1 rounded-xl border border-line px-3 py-2 text-[14px] outline-none focus:border-brand"
        />
        <button disabled={pending || !text.trim()} className="grid size-11 shrink-0 place-items-center self-end rounded-full bg-brand text-white disabled:opacity-50" aria-label="Send">
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
        </button>
      </div>
      {state && !state.ok && <p className="text-[12.5px] font-medium text-sale">{state.message}</p>}
    </form>
  );
}
