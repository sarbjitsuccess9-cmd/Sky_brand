"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { buttonClass } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import type { ActionResult } from "../types";

/** <form> bound to a server action: toasts the result, refreshes the page, optionally navigates / closes a sheet / resets. */
export function ActionForm({
  action,
  children,
  className,
  onOk,
  reset,
  encType,
}: {
  action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
  children: React.ReactNode;
  className?: string;
  onOk?: (r: NonNullable<ActionResult>) => void;
  reset?: boolean;
  encType?: "multipart/form-data";
}) {
  const [state, run] = useActionState(action, undefined);
  const { toast } = useToast();
  const router = useRouter();
  const seen = useRef<number>(undefined);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!state?.at || state.at === seen.current) return;
    seen.current = state.at;
    if (state.ok) {
      toast({ kind: "success", title: state.message ?? "Done" });
      if (reset) form.current?.reset();
      onOk?.(state);
      if (state.redirect) router.push(state.redirect);
      else router.refresh();
    } else toast({ kind: "error", title: "Couldn't do that", body: state.error });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <form ref={form} action={run} className={className} encType={encType}>
      {children}
    </form>
  );
}

export function SubmitButton({ children, variant = "primary", size = "md", className }: { children: React.ReactNode; variant?: "primary" | "dark" | "outline" | "danger" | "light"; size?: "sm" | "md" | "lg"; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={cn(buttonClass({ variant, size }), "gap-2", className)}>
      {pending && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

/** Small inline action (hire / approve / withdraw) as its own tiny form. */
export function QuickAction({ action, id, label, variant = "outline", size = "sm", extra }: { action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>; id: number; label: string; variant?: "primary" | "dark" | "outline" | "danger"; size?: "sm" | "md"; extra?: Record<string, string> }) {
  return (
    <ActionForm action={action}>
      <input type="hidden" name="id" value={id} />
      {Object.entries(extra ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <SubmitButton variant={variant} size={size}>{label}</SubmitButton>
    </ActionForm>
  );
}

export const fieldCls = "w-full rounded-xl border border-line bg-white px-3.5 text-[15px] text-ink outline-none transition placeholder:text-faint focus:border-brand focus:ring-4 focus:ring-brand/10";
