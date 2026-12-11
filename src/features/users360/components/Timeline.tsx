import Link from "next/link";
import { CalendarClock, CreditCard, FileText, GraduationCap, Headset, MessageSquare, MonitorSmartphone, Package, Bell, PenLine, ShieldCheck, UserPlus, Wallet, Banknote, Inbox, Crown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TimelineItem, Tone } from "../types";

const ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  account: UserPlus, orders: Package, payments: CreditCard, plan: Crown, sessions: MonitorSmartphone, support: Headset, enquiries: Inbox, chats: MessageSquare,
  documents: FileText, wallet: Wallet, funding: Banknote, learning: GraduationCap, notifications: Bell, notes: PenLine, admin: ShieldCheck,
};
const DOT: Record<Tone, string> = { brand: "bg-brand-50 text-brand", ok: "bg-ok/10 text-ok", warn: "bg-warn/10 text-warn", sale: "bg-sale/10 text-sale", dark: "bg-ink text-white", muted: "bg-mist text-muted" };

/** Newest first, grouped by day. */
export function Timeline({ items, empty = "Nothing here yet." }: { items: TimelineItem[]; empty?: string }) {
  if (!items.length) return <p className="py-6 text-center text-[13px] text-muted">{empty}</p>;
  const days: [string, TimelineItem[]][] = [];
  for (const it of items) {
    const d = it.at.slice(0, 10);
    const last = days[days.length - 1];
    if (last && last[0] === d) last[1].push(it);
    else days.push([d, [it]]);
  }
  return (
    <div className="space-y-5">
      {days.map(([day, list]) => (
        <div key={day}>
          <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-faint"><CalendarClock className="size-3.5" /> {new Date(day).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</p>
          <ol className="relative space-y-3 border-l border-line pl-5">
            {list.map((it, i) => {
              const Icon = ICON[it.kind] ?? CalendarClock;
              const body = (
                <>
                  <p className="text-[13px] font-medium text-ink">{it.title}</p>
                  {it.detail && <p className="text-[12px] text-muted">{it.detail}</p>}
                </>
              );
              return (
                <li key={i} className="relative">
                  <span className={cn("absolute -left-[31px] top-0 grid size-6 place-items-center rounded-full ring-4 ring-white", DOT[it.tone ?? "muted"])}><Icon className="size-3.5" /></span>
                  <div className="flex items-start justify-between gap-3">
                    {it.href ? <Link href={it.href} className="min-w-0 hover:underline">{body}</Link> : <div className="min-w-0">{body}</div>}
                    <time className="shrink-0 pt-0.5 text-[11px] tabular-nums text-faint">{it.at.slice(11, 16)}</time>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </div>
  );
}
