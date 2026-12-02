"use client";

import { useOptimistic, useTransition } from "react";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { toggleProductAction } from "../actions";

/** Live / hidden switch for a product row (optimistic). */
export function LiveSwitch({ id, live, name }: { id: number; live: boolean; name: string }) {
  const [on, setOn] = useOptimistic(live);
  const [, start] = useTransition();
  return (
    <span className="[--lq-checked:var(--phoenix-success)]">
      <LiquidToggle
        checked={on}
        label={`${name} is live`}
        onChange={(next) =>
          start(async () => {
            setOn(next);
            const fd = new FormData();
            fd.set("id", String(id));
            fd.set("status", next ? "1" : "0");
            await toggleProductAction(fd);
          })
        }
      />
    </span>
  );
}
