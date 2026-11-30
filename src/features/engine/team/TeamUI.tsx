"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MessageSquare, Phone, SendHorizonal, Video } from "lucide-react";
import { Field, FormError, Input, Textarea } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { bookMeetingAction, sendMessageAction } from "./actions";
import { SubmitButton, useActionToast } from "../shared/client";
import type { Message } from "./queries";

const MODES = [
  { v: "call", label: "Phone call", icon: Phone },
  { v: "video", label: "Video call", icon: Video },
  { v: "chat", label: "Live chat", icon: MessageSquare },
] as const;

function defaultSlot() {
  const d = new Date(Date.now() + 24 * 3600_000);
  d.setHours(11, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T11:00`;
}

export function BookMeetingForm() {
  const [mode, setMode] = useState<string>("video");
  const [state, action] = useActionState(bookMeetingAction, undefined);
  const form = useRef<HTMLFormElement>(null);
  useActionToast(state, () => form.current?.reset());
  return (
    <form ref={form} action={action} className="space-y-4">
      <input type="hidden" name="mode" value={mode} />
      <FormError message={state?.error} />
      <div className="grid grid-cols-3 gap-2">
        {MODES.map((m) => (
          <button
            key={m.v}
            type="button"
            onClick={() => setMode(m.v)}
            className={cn("flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-[12px] font-semibold transition", mode === m.v ? "border-brand bg-brand-50 text-brand" : "border-line text-muted hover:border-ink/30")}
            aria-pressed={mode === m.v}
          >
            <m.icon className="size-5" /> {m.label}
          </button>
        ))}
      </div>
      <Field label="What should we talk about?" htmlFor="m-topic">
        <Input id="m-topic" name="topic" required placeholder="Festive campaign, GST query, pricing review…" />
      </Field>
      <Field label="When" htmlFor="m-when" hint="9 AM – 9 PM, any day.">
        <Input id="m-when" name="scheduled_at" type="datetime-local" required defaultValue={defaultSlot()} />
      </Field>
      <Field label="Notes for your advisor" htmlFor="m-notes">
        <Textarea id="m-notes" name="notes" rows={2} />
      </Field>
      <SubmitButton className="w-full" arrow>
        Book it
      </SubmitButton>
    </form>
  );
}

export function ChatThread({ messages, me, advisor }: { messages: Message[]; me: string; advisor: string }) {
  const [state, action] = useActionState(sendMessageAction, undefined);
  const { toast } = useToast();
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight, behavior: "smooth" });
  }, [messages.length]);
  useEffect(() => {
    if (state?.ok) form.current?.reset();
    if (state?.error) toast({ kind: "error", title: state.error });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.at]);
  // Light polling so replies from the team appear without a reload.
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 20000);
    return () => clearInterval(t);
  }, [router]);

  return (
    <div className="flex h-[560px] flex-col">
      <div ref={box} className="flex-1 space-y-3 overflow-y-auto p-5" aria-live="polite">
        {messages.length === 0 && <p className="py-10 text-center text-[13px] text-muted">Say hello — the Sky team usually replies within an hour (9 AM – 9 PM).</p>}
        {messages.map((m, i) => {
          const mine = m.sender === "user";
          const showDay = i === 0 || messages[i - 1]!.created_at.slice(0, 10) !== m.created_at.slice(0, 10);
          return (
            <div key={m.id}>
              {showDay && <p className="my-2 text-center text-[11px] font-semibold uppercase tracking-wider text-faint">{formatDate(m.created_at, { weekday: "short", day: "numeric", month: "short" })}</p>}
              <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
                <div className={cn("max-w-[80%] rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed", mine ? "rounded-br-md bg-brand text-white" : "rounded-bl-md bg-mist text-ink")}>
                  {!mine && <p className="mb-0.5 text-[11px] font-semibold text-brand">{m.staff || advisor}</p>}
                  <p className="whitespace-pre-wrap">{m.body}</p>
                  <p className={cn("mt-1 text-right text-[10px]", mine ? "text-white/60" : "text-faint")}>
                    {mine ? me.split(" ")[0] : "Sky"} · {formatDate(m.created_at, { hour: "numeric", minute: "2-digit" })}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <form ref={form} action={action} className="flex items-end gap-2 border-t border-line p-3">
        <textarea
          name="body"
          rows={1}
          required
          placeholder="Type a message…"
          aria-label="Message"
          className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl border border-line bg-mist px-4 py-2.5 text-[14px] outline-none focus:border-brand focus:bg-white"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <SubmitButton className="size-11 shrink-0 !px-0">
          <SendHorizonal className="size-4" />
          <span className="sr-only">Send</span>
        </SubmitButton>
      </form>
    </div>
  );
}
