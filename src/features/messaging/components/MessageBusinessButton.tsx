"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Loader2, MessageCircle } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import { openThreadAction } from "../actions";
import { ChatPanel } from "./ChatPanel";

// "Message <business>" — opens (or resumes) a recorded conversation in a sheet, anywhere on the site.
//   <MessageBusinessButton targetRole="entrepreneur" targetId={owner} context={{ type: "seller", label: "Ask the seller" }} />
// Context decides the thread: one per (you, them, type, ref). Product page: { type: "product", ref: String(productId), label: product.name }.
type Props = {
  targetRole: "entrepreneur" | "vendor" | "retailer" | "network" | "franchise" | "customer";
  targetId: number;
  context?: { type?: string; ref?: string; label?: string };
  label?: string;
  className?: string;
  variant?: "solid" | "outline" | "ghost";
};
const styles = { solid: "bg-brand text-white hover:bg-brand-600", outline: "border border-line bg-white text-ink hover:border-ink", ghost: "text-ink hover:bg-mist" };

export function MessageBusinessButton({ targetRole, targetId, context, label = "Message us", className, variant = "solid" }: Props) {
  const [open, setOpen] = useState(false);
  const [thread, setThread] = useState<{ id: number; href: string } | null>(null);
  const [pending, start] = useTransition();
  const { toast } = useToast();

  const go = () =>
    start(async () => {
      const r = await openThreadAction({ targetRole, targetId, contextType: context?.type, contextRef: context?.ref, contextLabel: context?.label });
      if (r.ok && r.threadId) {
        setThread({ id: r.threadId, href: r.href ?? "#" });
        setOpen(true);
      } else if (r.needLogin) {
        window.location.href = `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
      } else toast({ kind: "error", title: "Couldn't open the chat", body: r.error });
    });

  return (
    <>
      <button type="button" onClick={go} disabled={pending} className={cn("inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-[14px] font-semibold transition active:scale-95 disabled:opacity-60", styles[variant], className)}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <MessageCircle className="size-4" />} {label}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Message" side="right">
        <div className="flex h-[78vh] flex-col sm:h-[calc(100vh-4.5rem)]">
          {thread && <ChatPanel threadId={thread.id} host="engine" className="min-h-0 flex-1" />}
          {thread && (
            <Link href={thread.href} className="border-t border-line px-4 py-2.5 text-center text-[12.5px] font-semibold text-brand">
              Open in my messages →
            </Link>
          )}
        </div>
      </Sheet>
    </>
  );
}
