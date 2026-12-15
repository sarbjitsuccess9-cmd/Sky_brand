"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Tag, X } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import { applyCouponAction, removeCouponAction } from "../memberActions";

export type SavedCoupon = { rid: number; code: string; text: string };
export type ClaimedCoupon = { code: string; title: string; text: string };

/** "Have a coupon?" — sends only a code; the price is worked out again on the server when you pay. */
export function CouponBox({ scope, refId, saved, claimed, prefill, className, tone = "light" }: { scope: string; refId: string; saved: SavedCoupon[]; claimed: ClaimedCoupon[]; prefill?: string; className?: string; tone?: "light" | "dark" }) {
  const [code, setCode] = useState(prefill ?? "");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const router = useRouter();
  const { toast } = useToast();

  const apply = (c: string) =>
    start(async () => {
      const r = await applyCouponAction(scope, refId, c);
      setMsg({ ok: r.ok, text: r.message });
      if (r.ok) {
        setCode("");
        toast({ kind: "success", title: r.message });
        router.refresh();
      }
    });
  const remove = (rid: number) =>
    start(async () => {
      const r = await removeCouponAction(rid);
      setMsg(null);
      toast({ kind: "info", title: r.message });
      router.refresh();
    });

  const dark = tone === "dark";
  return (
    <div className={cn("rounded-2xl border p-4", dark ? "border-white/15 bg-white/5 text-white" : "border-line bg-white", className)}>
      <p className={cn("flex items-center gap-2 text-[13px] font-semibold", dark ? "text-white" : "text-ink")}>
        <Tag className="size-4 text-brand" /> Have a coupon?
      </p>
      {saved.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {saved.map((s) => (
            <li key={s.rid} className="inline-flex items-center gap-1.5 rounded-full bg-ok/10 py-1 pl-3 pr-1.5 text-[12.5px] font-semibold text-ok">
              <span>{s.code}</span>
              <span className="font-normal text-ok/80">· {s.text}</span>
              <button type="button" onClick={() => remove(s.rid)} aria-label={`Remove ${s.code}`} className="grid size-5 place-items-center rounded-full hover:bg-ok/20">
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.trim()) apply(code);
        }}
      >
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="Enter your code"
          aria-label="Coupon code"
          maxLength={40}
          autoCapitalize="characters"
          className={cn("h-11 min-w-0 flex-1 rounded-xl border px-3.5 text-[14px] font-medium uppercase tracking-wide outline-none focus:border-brand focus:ring-4 focus:ring-brand/10", dark ? "border-white/20 bg-white/10 text-white placeholder:text-white/40" : "border-line bg-white text-ink placeholder:text-faint")}
        />
        <button type="submit" disabled={pending || !code.trim()} className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-ink px-4 text-[13px] font-semibold text-white transition hover:bg-brand disabled:opacity-50">
          {pending && <Loader2 className="size-3.5 animate-spin" />} Apply
        </button>
      </form>
      {msg && (
        <p role="status" className={cn("mt-2 text-[12.5px]", msg.ok ? "text-ok" : "text-sale")}>
          {msg.text}
        </p>
      )}
      {claimed.length > 0 && (
        <div className="mt-3">
          <p className={cn("text-[11.5px] font-semibold uppercase tracking-wider", dark ? "text-white/50" : "text-faint")}>Made for you</p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {claimed
              .filter((c) => !saved.some((s) => s.code === c.code))
              .map((c) => (
                <button key={c.code} type="button" onClick={() => apply(c.code)} disabled={pending} className="rounded-full border border-dashed border-brand/50 bg-brand-50 px-3 py-1 text-[12.5px] font-semibold text-brand hover:bg-brand hover:text-white disabled:opacity-50" title={c.title}>
                  {c.code} · {c.text}
                </button>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
