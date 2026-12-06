"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { removeBlockAction, resolveReportAction, setThreadStatusAction, staffReplyAction } from "../adminActions";

const btn = "inline-flex h-9 items-center rounded-full border border-line bg-white px-3.5 text-[12.5px] font-semibold hover:border-ink disabled:opacity-50";

function useAct() {
  const { toast } = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      toast({ kind: r.ok ? "success" : "error", title: r.ok ? (r.message ?? "Done") : "Couldn't do that", body: r.error });
      if (r.ok) {
        after?.();
        router.refresh();
      }
    });
  return { run, pending };
}

export function StaffReply({ threadId, closed }: { threadId: number; closed: boolean }) {
  const [text, setText] = useState("");
  const { run, pending } = useAct();
  return (
    <div className="space-y-2 rounded-2xl border border-line bg-white p-4">
      <p className="text-[13px] font-semibold">Join this conversation</p>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={2000} placeholder="Message both sides as the Sky team…" className="w-full rounded-xl border border-line px-3 py-2 text-[14px] outline-none focus:border-brand" />
      <div className="flex flex-wrap gap-2">
        <button className={btn} disabled={pending || !text.trim()} onClick={() => run(() => staffReplyAction(threadId, text), () => setText(""))}>Send as Sky team</button>
        <button className={btn} disabled={pending} onClick={() => run(() => setThreadStatusAction(threadId, closed ? "open" : "closed"))}>{closed ? "Reopen" : "Close conversation"}</button>
      </div>
    </div>
  );
}

export function ReportButtons({ id }: { id: number }) {
  const { run, pending } = useAct();
  return (
    <span className="flex gap-1.5">
      <button className={btn} disabled={pending} onClick={() => run(() => resolveReportAction(id, "reviewed"))}>Reviewed</button>
      <button className={btn} disabled={pending} onClick={() => run(() => resolveReportAction(id, "dismissed"))}>Dismiss</button>
    </span>
  );
}

export function UnblockButton({ id }: { id: number }) {
  const { run, pending } = useAct();
  return <button className={btn} disabled={pending} onClick={() => run(() => removeBlockAction(id))}>Remove block</button>;
}
