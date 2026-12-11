"use client";

import { useState, useTransition } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { markDraftUsedAction, suggestReplyAction, suggestRequestDraftAction } from "../ai/actions";

/**
 * "Suggest reply" for staff. Draft only — the text lands in the composer (or a copy box) and a person edits and sends it.
 * When AI is off (no key / switch / budget) the button stays visible but disabled and says why — it never errors.
 */
export function SuggestReply({ kind = "chat", refId, off, onUse, label = "Suggest reply" }: { kind?: "chat" | "request"; refId: number; off?: string | null; onUse?: (text: string) => void; label?: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  if (off) {
    return (
      <span title={off} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-dashed border-line px-2.5 text-[12.5px] text-faint" data-testid="ai-off">
        <Sparkles className="size-3.5" /> AI suggestions are off
      </span>
    );
  }
  return (
    <span className="inline-flex flex-col gap-1.5">
      <button
        type="button"
        data-testid="ai-suggest"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setMsg(null);
            const r = kind === "chat" ? await suggestReplyAction(refId) : await suggestRequestDraftAction(refId);
            if (r.ok && r.text) {
              if (onUse) {
                onUse(r.text);
                void markDraftUsedAction(kind, refId);
              } else setDraft(r.text);
            } else setMsg(r.reason ?? "No suggestion this time.");
          })
        }
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-brand/30 bg-brand-50 px-2.5 text-[12.5px] font-semibold text-brand-700 hover:border-brand disabled:opacity-60"
      >
        {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />} {label}
      </button>
      {msg && <span className="text-[12px] text-muted">{msg}</span>}
      {draft && (
        <span className="block max-w-md rounded-xl border border-line bg-mist p-2.5 text-[12.5px] leading-relaxed text-ink">
          <span className="whitespace-pre-wrap">{draft}</span>
          <span className="mt-1.5 flex gap-3 text-[12px] font-semibold">
            <button type="button" className="text-brand" onClick={() => void navigator.clipboard?.writeText(draft)}>Copy</button>
            <button type="button" className="text-muted" onClick={() => setDraft(null)}>Dismiss</button>
          </span>
          <span className="mt-1 block text-[11px] font-normal text-faint">AI draft — check it before you use it.</span>
        </span>
      )}
    </span>
  );
}
