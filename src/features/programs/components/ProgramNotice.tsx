"use client";

import Link from "next/link";
import { UserCheck } from "lucide-react";
import { cn } from "@/lib/utils";

/** "You're already registered with the <program> program — please log in to continue." */
export function ProgramNotice({ message, loginHref, switchHref, className }: { message: string; loginHref: string; switchHref?: string; className?: string }) {
  return (
    <div role="status" className={cn("flex flex-wrap items-center gap-3 rounded-2xl border border-brand/25 bg-brand-50 p-4 text-[14px]", className)}>
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand text-white">
        <UserCheck className="size-4" />
      </span>
      <p className="min-w-0 flex-1 font-medium text-ink">{message}</p>
      <Link href={loginHref} className="inline-flex h-9 items-center rounded-full bg-ink px-4 text-[13px] font-semibold text-white transition hover:bg-brand">
        Log in
      </Link>
      {switchHref && (
        <Link href={switchHref} className="text-[13px] font-semibold text-brand hover:underline">
          Switch program instead
        </Link>
      )}
    </div>
  );
}
