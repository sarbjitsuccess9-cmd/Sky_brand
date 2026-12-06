import Link from "next/link";
import { Megaphone } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Announcement } from "../schema";

const TONE = { brand: "bg-brand text-white", sale: "bg-sale text-white", dark: "bg-ink text-white" } as const;

/** Slim top bar from the "announcement" setting (Admin → App settings). */
export function AnnouncementBar({ a }: { a: Announcement }) {
  if (!a.on || !a.text) return null;
  const inner = (
    <span className="flex w-full min-w-0 items-center justify-center gap-2">
      <Megaphone className="size-3.5 shrink-0" /> <span className="min-w-0 truncate">{a.text}</span>
      {a.link && <span className="hidden font-semibold underline underline-offset-2 sm:inline">Learn more</span>}
    </span>
  );
  return (
    <div className={cn("overflow-hidden px-4 py-1.5 text-center text-[12.5px] font-medium", TONE[a.tone])}>
      {a.link ? (
        <Link href={a.link} className="block">
          {inner}
        </Link>
      ) : (
        inner
      )}
    </div>
  );
}
