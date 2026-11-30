"use client";

import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { Button } from "@/components/ui/Button";
import type { ActionResult } from "./context";

/** Shows a toast whenever a server action returns a new result. Returns the result for inline errors. */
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
      toast({ kind: "error", title: "Couldn't save that", body: state.error });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.at]);
  return state;
}

/** Submit button that shows a spinner while its form's action runs. */
export function SubmitButton({
  children,
  variant = "primary",
  size = "md",
  className,
  arrow,
}: {
  children: React.ReactNode;
  variant?: "primary" | "dark" | "outline" | "light" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
  className?: string;
  arrow?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} size={size} className={className} disabled={pending} arrow={arrow && !pending}>
      {pending && <Loader2 className="size-4 animate-spin" />}
      {children}
    </Button>
  );
}

/** Copies text to the clipboard with a toast. */
export function CopyButton({ text, label = "Copy link", className }: { text: string; label?: string; className?: string }) {
  const { toast } = useToast();
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          toast({ kind: "success", title: "Copied", body: text });
        } catch {
          toast({ kind: "info", title: "Copy this link", body: text });
        }
      }}
    >
      {label}
    </Button>
  );
}
