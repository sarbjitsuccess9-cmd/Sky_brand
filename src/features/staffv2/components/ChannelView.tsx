"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Send } from "lucide-react";
import { pollChannelAction, sendStaffMessage } from "../actions-work";
import type { Msg } from "../work";

/** Live view of one recorded staff channel: polls every 4 s, sends through the server action (every message is stored, none can be edited). */
export function ChannelView({ channelId, me, initial }: { channelId: number; me: number; initial: Msg[] }) {
  const [msgs, setMsgs] = useState<Msg[]>(initial);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const last = useRef(initial[initial.length - 1]?.id ?? 0);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t = setInterval(async () => {
      const more = await pollChannelAction(channelId, last.current).catch(() => []);
      if (more.length) { last.current = more[more.length - 1]!.id; setMsgs((m) => [...m, ...more.filter((x) => !m.some((y) => y.id === x.id))]); }
    }, 4000);
    return () => clearInterval(t);
  }, [channelId]);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [msgs.length]);
  const send = () => {
    const body = text.trim();
    if (!body) return;
    start(async () => {
      const r = await sendStaffMessage(channelId, body);
      if (!r.ok) { setErr(r.error ?? "Couldn't send."); return; }
      setErr(""); setText("");
      const more = await pollChannelAction(channelId, last.current);
      if (more.length) { last.current = more[more.length - 1]!.id; setMsgs((m) => [...m, ...more.filter((x) => !m.some((y) => y.id === x.id))]); }
    });
  };
  return (
    <div className="flex h-[min(70vh,560px)] flex-col rounded-2xl border border-line bg-white">
      <div ref={box} className="flex-1 space-y-2 overflow-y-auto p-3" data-testid="channel-messages">
        {msgs.length === 0 && <p className="py-8 text-center text-sm text-muted">Say hello. Everything here is recorded.</p>}
        {msgs.map((m) =>
          m.kind === "system" ? <p key={m.id} className="text-center text-[11px] text-faint">{m.body}</p> : (
            <div key={m.id} className={`flex ${m.sender_id === me ? "justify-end" : ""}`}>
              <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-[13px] ${m.kind === "handoff" ? "border border-warn/30 bg-warn/5" : m.sender_id === me ? "bg-brand text-white" : "bg-mist"}`}>
                {m.sender_id !== me && <p className="mb-0.5 text-[11px] font-semibold opacity-70">{m.sender}</p>}
                {m.body}
              </div>
            </div>
          ),
        )}
      </div>
      <div className="border-t border-line p-2">
        {err && <p className="px-1 pb-1 text-[12px] text-sale">{err}</p>}
        <div className="flex gap-2">
          <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && send()} placeholder="Write a message…" aria-label="Message" className="h-10 min-w-0 flex-1 rounded-full border border-line px-4 text-[13px] outline-none focus:border-brand" />
          <button onClick={send} disabled={pending} className="grid size-10 place-items-center rounded-full bg-brand text-white disabled:opacity-60" aria-label="Send"><Send className="size-4" /></button>
        </div>
      </div>
    </div>
  );
}
