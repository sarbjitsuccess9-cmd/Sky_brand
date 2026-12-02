"use client";

import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { btnClass } from "./kit";
import type { ActionResult } from "../result";

/** Shows a toast whenever a server action returns a new result. */
export function useActionToast(state: ActionResult, onOk?: (s: NonNullable<ActionResult>) => void) {
  const { toast } = useToast();
  const seen = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!state?.at || state.at === seen.current) return;
    seen.current = state.at;
    if (state.ok) {
      toast({ kind: "success", title: state.message ?? "Saved" });
      onOk?.(state);
    } else if (state.error) {
      toast({ kind: "error", title: "Couldn't do that", body: state.error });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.at]);
  return state;
}

type V = Parameters<typeof btnClass>[0];

/** Submit button with a spinner while the form's action runs. */
export function SubmitBtn({
  children,
  variant = "primary",
  size = "md",
  className,
  confirm,
  name,
  value,
}: {
  children: React.ReactNode;
  variant?: V;
  size?: "sm" | "md" | "lg";
  className?: string;
  confirm?: string;
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      className={btnClass(variant, size, false, className)}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {pending && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}
