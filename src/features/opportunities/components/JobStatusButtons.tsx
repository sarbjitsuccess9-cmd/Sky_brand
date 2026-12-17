"use client";

import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ActionState } from "../types";
import { useAct } from "./useAct";

type Act = (p: ActionState, fd: FormData) => Promise<ActionState>;
export function JobStatusButtons({ id, status, action }: { id: number; status: string; action: Act }) {
  const [, act, pending] = useAct(action);
  const opts: { to: string; label: string; danger?: boolean }[] =
    status === "open" ? [{ to: "paused", label: "Pause" }, { to: "closed", label: "Close role", danger: true }]
    : status === "paused" ? [{ to: "open", label: "Resume" }, { to: "closed", label: "Close role", danger: true }]
    : status === "pending" ? [{ to: "draft", label: "Withdraw from review" }]
    : status === "draft" ? [{ to: "closed", label: "Discard", danger: true }]
    : status === "rejected" ? [{ to: "draft", label: "Back to draft to edit" }] : [];
  if (!opts.length) return null;
  return (
    <form action={act} className="flex flex-wrap gap-2">
      <input type="hidden" name="id" value={id} />
      {opts.map((o) => (
        <button key={o.to} name="to" value={o.to} disabled={pending} className={cn("inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold disabled:opacity-60", o.danger ? "bg-sale/10 text-sale hover:bg-sale hover:text-white" : "border border-line hover:border-ink")}>
          {pending && <Loader2 className="size-3.5 animate-spin" />}{o.label}
        </button>
      ))}
    </form>
  );
}
