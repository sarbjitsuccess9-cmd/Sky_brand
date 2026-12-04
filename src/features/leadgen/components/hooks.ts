"use client";

import { useEffect, useRef } from "react";
import { useToast } from "@/components/ui/Toast";
import type { ActionResult } from "../types";

/** Shows a toast when a server action result arrives and runs onOk after a success. */
export function useResultToast(state: ActionResult, onOk?: (s: NonNullable<ActionResult>) => void) {
  const { toast } = useToast();
  const seen = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!state?.at || state.at === seen.current) return;
    seen.current = state.at;
    if (state.ok) {
      toast({ kind: "success", title: state.message ?? "Done" });
      onOk?.(state);
    } else toast({ kind: "error", title: "Couldn't do that", body: state.error });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
}
