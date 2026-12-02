"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { LiquidToggle } from "@/components/ui/LiquidGlass";

/** Liquid-glass on/off filters for /experts. They just rewrite the URL; the server does the filtering. */
export function ExpertToggles({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();

  const set = (key: string, on: boolean) => {
    const next = new URLSearchParams(sp.toString());
    if (on) next.set(key, "1");
    else next.delete(key);
    start(() => router.push(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  };

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
      <label className="flex items-center gap-2.5 text-[13px] font-medium text-ink">
        <LiquidToggle checked={sp.get("free") === "1"} onChange={(v) => set("free", v)} label="Free first session" />
        Free first session
      </label>
      {signedIn && (
        <label className="flex items-center gap-2.5 text-[13px] font-medium text-ink">
          <LiquidToggle checked={sp.get("online") === "1"} onChange={(v) => set("online", v)} label="Online only" />
          Online only
        </label>
      )}
      {pending && <Loader2 className="size-4 animate-spin text-brand" aria-label="Updating" />}
    </div>
  );
}
