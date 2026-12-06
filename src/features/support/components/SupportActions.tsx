"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, MessageCircle, PhoneCall, Send } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { cn } from "@/lib/utils";
import { chipAction, pollChatAction, requestCallbackAction, resumeChatAction, sendChatAction, startChatAction, typingAction, type ChatState } from "../actions";
import type { ChatMessage } from "../server";

// Live chat + "call me" for any page. `topic` routes to a team (sky_support_teams), e.g. "platform:amazon", "leadgen",
// "mlm", "warehouse". Guests can chat too (name + phone, remembered by a cookie).
type Props = { topic: string; context?: string; label?: string; className?: string; variant?: "solid" | "outline" | "ghost" };

const base = "inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-[14px] font-semibold transition active:scale-95";
const styles = { solid: "bg-brand text-white hover:bg-brand-600", outline: "border border-line bg-white text-ink hover:border-ink", ghost: "text-ink hover:bg-mist" };
const field = "h-11 w-full rounded-xl border border-line bg-white px-3 text-[14px] outline-none focus:border-brand";

export function LiveChatButton({ topic, context, label = "Live chat with us", className, variant = "solid" }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn(base, styles[variant], className)}>
        <MessageCircle className="size-4" /> {label}
      </button>
      <ChatDrawer open={open} onClose={() => setOpen(false)} topic={topic} context={context} />
    </>
  );
}

export function CallbackButton({ topic, context, label = "Get a call", className, variant = "outline" }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn(base, styles[variant], className)}>
        <PhoneCall className="size-4" /> {label}
      </button>
      <CallbackDrawer open={open} onClose={() => setOpen(false)} topic={topic} context={context} />
    </>
  );
}

export function ChatDrawer({ open, onClose, topic, context }: { open: boolean; onClose: () => void; topic: string; context?: string }) {
  const [state, setState] = useState<ChatState | null>(null);
  const [text, setText] = useState(context ? `Hi! I need help with ${context}.` : "");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const lastTyping = useRef(0);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    resumeChatAction(topic).then((s) => alive && setState(s));
    return () => {
      alive = false;
    };
  }, [open, topic]);

  // Poll every 3 s: new messages, queue position, who joined, typing, "Seen". Also nudges server-side routing.
  const lastId = state?.messages.at(-1)?.id ?? 0;
  useEffect(() => {
    if (!open || !state?.threadId) return;
    const t = setInterval(async () => {
      const r = await pollChatAction(state.threadId, lastId);
      if (r.ok) setState((s) => (s ? { ...s, status: r.view?.status ?? s.status, view: r.view ?? s.view, messages: r.messages?.length ? [...s.messages, ...r.messages] : s.messages } : s));
    }, 3000);
    return () => clearInterval(t);
  }, [open, state?.threadId, lastId]);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [state?.messages.length, state?.view?.staffTyping]);

  const send = useCallback(async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    const r = state?.threadId ? await sendChatAction(state.threadId, text) : await startChatAction({ topic, context, name, phone, message: text });
    if (r.ok && r.state) {
      setState(r.state);
      setText("");
    } else setError(r.error ?? "Couldn't send.");
    setBusy(false);
  }, [text, busy, state, topic, context, name, phone]);

  const pickChip = async (i: number) => {
    if (!state?.threadId) return;
    setBusy(true);
    await chipAction(state.threadId, i);
    const r = await pollChatAction(state.threadId, 0);
    if (r.ok && r.messages) setState((s) => (s ? { ...s, messages: r.messages!, view: r.view ?? s.view } : s));
    setBusy(false);
  };

  const view = state?.view;
  const lastBotChips = [...(state?.messages ?? [])].reverse().find((m) => m.chips?.length);
  const lastMine = [...(state?.messages ?? [])].reverse().find((m) => m.sender === "member");

  return (
    <Sheet open={open} onClose={onClose} title="Live chat with Sky Brand">
      <div className="flex h-full min-h-[60vh] flex-col">
        {view && (view.staff || view.queue) && (
          <div className="flex items-center gap-3 border-b border-line bg-white px-4 py-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand to-night-3 font-display text-[14px] font-bold text-white">{view.staff ? view.staff.firstName.slice(0, 1).toUpperCase() : "…"}</span>
            <div className="min-w-0 text-[13px] leading-tight">
              {view.staff ? (
                <>
                  <p className="font-semibold">{view.staff.firstName} · Sky Brand team</p>
                  <p className="flex items-center gap-1 text-[12px] text-ok"><span className="size-1.5 rounded-full bg-ok" /> Online now</p>
                </>
              ) : (
                <>
                  <p className="font-semibold">You&apos;re #{view.queue!.position} in the queue</p>
                  <p className="text-[12px] text-muted">About {view.queue!.eta} — we&apos;ll connect you the moment someone is free</p>
                </>
              )}
            </div>
          </div>
        )}
        <div ref={list} className="flex-1 space-y-2.5 overflow-y-auto bg-mist/60 p-4">
          {!state ? (
            <p className="flex items-center gap-2 text-[13px] text-muted">
              <Loader2 className="size-4 animate-spin" /> Opening your chat…
            </p>
          ) : state.messages.length === 0 ? (
            <div className="rounded-2xl bg-white p-4 text-[14px] shadow-card">
              <p className="font-semibold">A real person, not just a bot.</p>
              <p className="mt-1 text-muted">Tell us what you need — a specialist from the right team joins in minutes (9 AM – 9 PM).</p>
            </div>
          ) : (
            state.messages.map((m) => (
              <div key={m.id}>
                <Bubble m={m} />
                {m.id === lastMine?.id && view && view.seenUpTo >= m.id && <p className="mt-0.5 text-right text-[11px] text-muted">Seen ✓✓</p>}
                {view?.chipsOpen && lastBotChips?.id === m.id && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {m.chips!.map((c, i) => (
                      <button key={c.label} type="button" disabled={busy} onClick={() => pickChip(i)} className="rounded-full border border-brand/30 bg-white px-3 py-1.5 text-[13px] font-semibold text-brand transition hover:bg-brand hover:text-white disabled:opacity-50">
                        {c.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
          {view?.staffTyping && (
            <p className="flex items-center gap-1.5 text-[12px] text-muted">
              <span className="flex gap-0.5">{[0, 1, 2].map((i) => <span key={i} className="size-1.5 animate-bounce rounded-full bg-muted" style={{ animationDelay: `${i * 120}ms` }} />)}</span> {view.staff?.firstName ?? "Our team"} is typing…
            </p>
          )}
        </div>
        <div className="space-y-2 border-t border-line bg-white p-4">
          {state?.needsDetails && !state.threadId && (
            <div className="grid grid-cols-2 gap-2">
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className={field} autoComplete="name" />
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" inputMode="tel" className={field} autoComplete="tel" />
            </div>
          )}
          {state?.status === "closed" && <p className="text-[12px] text-muted">This chat was closed — write below and we&apos;ll reopen it.</p>}
          {error && <p className="text-[13px] font-medium text-sale">{error}</p>}
          <div className="flex gap-2">
            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (state?.threadId && Date.now() - lastTyping.current > 2500) {
                  lastTyping.current = Date.now();
                  void typingAction(state.threadId);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              rows={2}
              placeholder="Type your message…"
              className="min-h-11 flex-1 resize-none rounded-xl border border-line px-3 py-2.5 text-[14px] outline-none focus:border-brand"
            />
            <button type="button" onClick={send} disabled={busy || !text.trim()} className="grid size-11 shrink-0 place-items-center self-end rounded-full bg-brand text-white disabled:opacity-50" aria-label="Send">
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            </button>
          </div>
        </div>
      </div>
    </Sheet>
  );
}

function Bubble({ m }: { m: ChatMessage }) {
  if (m.sender === "system") return <p className="mx-auto max-w-[85%] text-center text-[12px] text-muted">{m.body}</p>;
  const mine = m.sender === "member";
  const bot = m.sender === "bot";
  return (
    <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
      <div className={cn("max-w-[80%] rounded-2xl px-3.5 py-2 text-[14px] leading-snug", mine ? "rounded-br-md bg-brand text-white" : bot ? "rounded-bl-md border border-dashed border-line bg-white/70" : "rounded-bl-md bg-white shadow-card")}>
        {!mine && <p className="mb-0.5 text-[11px] font-semibold text-brand">{bot ? "Sky assistant" : m.staff_name || "Sky Brand"}</p>}
        <p className="whitespace-pre-wrap">{m.body}</p>
      </div>
    </div>
  );
}

export function CallbackDrawer({ open, onClose, topic, context }: { open: boolean; onClose: () => void; topic: string; context?: string }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    const r = await requestCallbackAction({
      topic,
      context,
      name: String(fd.get("name") ?? ""),
      phone: String(fd.get("phone") ?? ""),
      preferred_time: String(fd.get("preferred_time") ?? ""),
      note: String(fd.get("note") ?? ""),
    });
    setBusy(false);
    if (r.ok) setDone(r.message ?? "We'll call you soon.");
    else setError(r.error ?? "Please check the form.");
  };
  return (
    <Sheet open={open} onClose={onClose} title="Get a call from our team">
      {done ? (
        <div className="p-6 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-ok/10 text-ok">
            <PhoneCall className="size-6" />
          </span>
          <p className="mt-4 font-display text-xl font-bold">You&apos;re on our list</p>
          <p className="mt-1 text-[14px] text-muted">{done}</p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3 p-5">
          <p className="text-[14px] text-muted">Leave your number — a specialist calls you back{context ? ` about ${context}` : ""}.</p>
          <input name="name" required placeholder="Your name" className={field} autoComplete="name" />
          <input name="phone" required placeholder="Phone number" inputMode="tel" className={field} autoComplete="tel" />
          <select name="preferred_time" className={field} defaultValue="As soon as possible">
            {["As soon as possible", "Morning (9 – 12)", "Afternoon (12 – 4)", "Evening (4 – 9)"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <textarea name="note" rows={3} placeholder="What should we prepare? (optional)" className="w-full rounded-xl border border-line px-3 py-2.5 text-[14px] outline-none focus:border-brand" />
          {error && <p className="text-[13px] font-medium text-sale">{error}</p>}
          <button type="submit" disabled={busy} className={cn(base, styles.solid, "w-full")}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <PhoneCall className="size-4" />} Call me
          </button>
        </form>
      )}
    </Sheet>
  );
}

/** Mounted on /support: opens the chat (#chat) or callback (#call) drawer from a link like /support?topic=leadgen#chat. */
export function SupportAnchors() {
  const [mode, setMode] = useState<null | "chat" | "call">(null);
  const [topic, setTopic] = useState("general");
  useEffect(() => {
    const sync = () => {
      const t = new URLSearchParams(window.location.search).get("topic");
      if (t && /^[a-z0-9:_\-/.]{1,80}$/i.test(t)) setTopic(t);
      setMode(window.location.hash === "#chat" ? "chat" : window.location.hash === "#call" ? "call" : null);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const close = () => {
    setMode(null);
    history.replaceState(null, "", window.location.pathname + window.location.search);
  };
  return (
    <>
      <ChatDrawer open={mode === "chat"} onClose={close} topic={topic} />
      <CallbackDrawer open={mode === "call"} onClose={close} topic={topic} />
    </>
  );
}
