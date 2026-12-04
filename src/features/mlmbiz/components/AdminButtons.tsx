"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Select } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { setProgramStatusAction, settleBillAction } from "../adminActions";

export function StatusSelect({ id, status }: { id: number; status: string }) {
  const [v, setV] = useState(status);
  const [p, start] = useTransition();
  const router = useRouter();
  const { toast } = useToast();
  return (
    <div className="flex items-center gap-1.5">
      <Select value={v} disabled={p} onChange={(e) => setV(e.target.value)} className="h-9 w-40 text-[13px]" aria-label="Status">
        {["draft", "awaiting_payment", "pending_review", "live", "paused", "closed"].map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
      </Select>
      <button type="button" disabled={p || v === status} onClick={() => start(async () => { const r = await setProgramStatusAction(id, v); toast({ kind: r.ok ? "success" : "error", title: r.message }); router.refresh(); })} className="h-9 rounded-full bg-ink px-3.5 text-[12.5px] font-semibold text-white disabled:opacity-40">Apply</button>
    </div>
  );
}

export function SettleBill({ id }: { id: number }) {
  const [p, start] = useTransition();
  const router = useRouter();
  const { toast } = useToast();
  const go = (k: "paid" | "waived") => start(async () => { const r = await settleBillAction(id, k); toast({ kind: r.ok ? "success" : "error", title: r.message }); router.refresh(); });
  return (
    <div className="flex gap-1.5">
      <button type="button" disabled={p} onClick={() => go("paid")} className="h-8 rounded-full border border-line px-3 text-[12px] font-semibold hover:border-ink">Mark paid</button>
      <button type="button" disabled={p} onClick={() => go("waived")} className="h-8 rounded-full border border-line px-3 text-[12px] font-semibold hover:border-ink">Waive</button>
    </div>
  );
}
