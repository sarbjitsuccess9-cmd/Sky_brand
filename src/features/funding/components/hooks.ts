"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { useToast } from "@/components/ui/Toast";
import type { FundingActionResult } from "../types";

/**
 * Run a server action from a form WITHOUT React's automatic form reset (so a rejected long form keeps what the member typed),
 * and toast the result. Use: const [run, pending] = useFundingAction(action, onOk); <form onSubmit={(e) => { e.preventDefault(); run(new FormData(e.currentTarget)); }}>
 */
export function useFundingAction(action: (prev: FundingActionResult, fd: FormData) => Promise<FundingActionResult>, onOk?: () => void) {
  const { toast } = useToast();
  const [state, formAction, pending] = useActionState(action, undefined);
  const seen = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!state?.at || state.at === seen.current) return;
    seen.current = state.at;
    if (state.ok) {
      toast({ kind: "success", title: state.message ?? "Done" });
      onOk?.();
    } else if (state.error) {
      toast({ kind: "error", title: "Couldn't do that", body: state.error });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.at]);
  const run = (fd: FormData) => startTransition(() => formAction(fd));
  return [run, pending] as const;
}
