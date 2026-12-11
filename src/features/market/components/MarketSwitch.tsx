"use client";

import { useState, useTransition } from "react";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import { setMarketSwitch } from "../actions";

/** On/off switch for the global market chart or one panel. Flips at once, rolls back and says why if the server refuses. */
export function MarketSwitch({ flagKey, label, enabled, disabled }: { flagKey: string; label: string; enabled: boolean; disabled?: boolean }) {
  const [on, setOn] = useState(enabled);
  const [pending, start] = useTransition();
  const { toast } = useToast();
  return (
    <button
      type="button" role="switch" aria-checked={on} aria-label={`${label}: ${on ? "on" : "off"}`} disabled={disabled || pending}
      onClick={() => {
        const next = !on;
        setOn(next);
        start(async () => {
          const fd = new FormData();
          fd.set("key", flagKey);
          fd.set("enabled", next ? "1" : "0");
          const r = await setMarketSwitch(undefined, fd);
          if (r) toast({ kind: r.ok ? "success" : "error", title: r.message });
          if (r && !r.ok) setOn(!next);
        });
      }}
      className={cn("relative h-8 w-14 shrink-0 rounded-full transition-colors disabled:opacity-50", on ? "bg-ok" : "bg-faint/50")}
    >
      <span className={cn("absolute top-1 size-6 rounded-full bg-white shadow transition-all", on ? "left-[30px]" : "left-1")} />
    </button>
  );
}
