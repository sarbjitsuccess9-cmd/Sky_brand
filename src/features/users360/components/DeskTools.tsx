"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Phone, Send } from "lucide-react";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { cn } from "@/lib/utils";
import { createDeskRequestAction } from "../desk/actions";
import { DESK_TOPICS } from "../desk/topics";

const input = "h-10 w-full rounded-xl border border-line bg-white px-3 text-[13px] outline-none focus:border-brand";

/** "/" jumps to the search box from anywhere on the desk. */
export function DeskKeys() {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(t.tagName)) {
        e.preventDefault();
        document.querySelector<HTMLInputElement>("[data-desk-search]")?.focus();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);
  return null;
}

/** Canned replies: click or press Alt+1…9 to copy one to the clipboard. {name} is filled in. */
export function CannedReplies({ replies, name }: { replies: { id: number; title: string; body: string }[]; name: string }) {
  const [done, setDone] = useState<number | null>(null);
  const first = name.split(/\s+/)[0] || "there";
  const copy = (r: { id: number; body: string }) => {
    const text = r.body.replace(/\{name\}/g, first);
    void navigator.clipboard?.writeText(text);
    setDone(r.id);
    setTimeout(() => setDone(null), 1500);
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      const n = Number(e.key);
      if (n >= 1 && n <= 9 && replies[n - 1]) {
        e.preventDefault();
        copy(replies[n - 1]!);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replies, name]);
  return (
    <ul className="space-y-1.5">
      {replies.slice(0, 12).map((r, i) => (
        <li key={r.id}>
          <button type="button" onClick={() => copy(r)} className="group flex w-full items-start gap-2.5 rounded-xl border border-line bg-white px-3 py-2 text-left hover:border-brand">
            <kbd className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded bg-mist text-[10px] font-semibold text-muted", i > 8 && "invisible")}>{i + 1}</kbd>
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-semibold text-ink">{r.title}</span>
              <span className="line-clamp-2 text-[12px] text-muted">{r.body.replace(/\{name\}/g, first)}</span>
            </span>
            {done === r.id ? <Check className="mt-0.5 size-4 text-ok" /> : <Copy className="mt-0.5 size-4 text-faint group-hover:text-brand" />}
          </button>
        </li>
      ))}
      {replies.length === 0 && <li className="text-[13px] text-muted">No canned replies yet — add them in Support → Canned replies.</li>}
    </ul>
  );
}

export function QuickRequest({ role, id }: { role: string; id: number }) {
  return (
    <ActionForm action={createDeskRequestAction} resetOnSuccess className="space-y-2">
      <input type="hidden" name="role" value={role} />
      <input type="hidden" name="id" value={id} />
      <select name="topic" className={input} aria-label="Topic">{DESK_TOPICS.map((t) => <option key={t}>{t}</option>)}</select>
      <textarea name="details" rows={3} maxLength={1500} placeholder="What does the person need? One or two lines." className="w-full rounded-xl border border-line bg-white px-3 py-2 text-[13px] outline-none focus:border-brand" />
      <div className="grid grid-cols-2 gap-2">
        <SubmitButton name="kind" value="request" variant="dark"><Send className="size-3.5" /> Create request</SubmitButton>
        <SubmitButton name="kind" value="callback" variant="outline"><Phone className="size-3.5" /> Book call-back</SubmitButton>
      </div>
    </ActionForm>
  );
}
