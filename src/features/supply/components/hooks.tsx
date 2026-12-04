"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Loader2, Star } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { Sheet } from "@/components/ui/Interactive";
import { useState } from "react";
import { cn } from "@/lib/utils";
import type { Theme } from "./theme";

type R = { ok?: boolean; error?: string; message?: string; id?: number };

/** run(() => action(...)) → toast the outcome and refresh server data. */
export function useRun() {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const run = <T extends R>(fn: () => Promise<T>, onOk?: (r: T) => void) =>
    start(async () => {
      const r = await fn();
      if (r.ok) {
        toast({ kind: "success", title: r.message ?? "Done" });
        onOk?.(r);
        router.refresh();
      } else toast({ kind: "error", title: "Couldn't do that", body: r.error });
    });
  return { run, pending };
}

export function Spin({ on }: { on: boolean }) {
  return on ? <Loader2 className="size-4 animate-spin" /> : null;
}

export function Stars({ avg, n, className }: { avg: number | null; n: number; className?: string }) {
  if (!n || avg === null) return <span className={cn("text-[12px] opacity-60", className)}>No ratings yet</span>;
  return (
    <span className={cn("inline-flex items-center gap-1 text-[12.5px] font-semibold", className)}>
      <Star className="size-3.5 fill-current text-amber-500" /> {avg.toFixed(1)} <span className="font-normal opacity-60">({n})</span>
    </span>
  );
}

/** Star picker in a side panel. onSubmit receives stars + comment. */
export function RateSheet({
  open,
  onClose,
  title,
  initial,
  t,
  onSubmit,
  busy,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  initial?: number | null;
  t: Theme;
  onSubmit: (stars: number, comment: string) => void;
  busy: boolean;
}) {
  const [stars, setStars] = useState(initial ?? 0);
  const [comment, setComment] = useState("");
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className={cn("space-y-4 p-5", t.strong)}>
        <div className="flex gap-1.5" role="radiogroup" aria-label="Stars">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={stars === n} onClick={() => setStars(n)} className="rounded-lg p-1 transition hover:scale-110" aria-label={`${n} star${n > 1 ? "s" : ""}`}>
              <Star className={cn("size-9", n <= stars ? "fill-amber-400 text-amber-500" : "text-slate-300")} />
            </button>
          ))}
        </div>
        <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={4} maxLength={500} placeholder="What was it like working with them? (optional)" className={t.textarea} />
        <button type="button" disabled={!stars || busy} onClick={() => onSubmit(stars, comment)} className={cn(t.btn, "w-full")}>
          <Spin on={busy} /> Save rating
        </button>
      </div>
    </Sheet>
  );
}
