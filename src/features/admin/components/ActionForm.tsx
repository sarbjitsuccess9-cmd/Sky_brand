"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import type { ActionResult } from "../types";

type Action = (prev: ActionResult, fd: FormData) => Promise<ActionResult>;

/** <form> bound to an admin server action; shows a toast with the result. */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess,
  onSuccess,
}: {
  action: Action;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  onSuccess?: () => void;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const { toast } = useToast();
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!state) return;
    toast({ kind: state.ok ? "success" : "error", title: state.message });
    if (state.ok) {
      if (resetOnSuccess) ref.current?.reset();
      onSuccess?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.ts]);
  return (
    <form ref={ref} action={formAction} className={className}>
      {children}
    </form>
  );
}

/** Submit button that shows a spinner while its form is saving. */
export function SubmitButton({
  children,
  className,
  variant = "primary",
  size = "md",
  name,
  value,
  title,
}: {
  children: React.ReactNode;
  className?: string;
  variant?: "primary" | "dark" | "outline" | "ghost" | "danger" | "ok";
  size?: "xs" | "sm" | "md";
  name?: string;
  value?: string;
  title?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name={name}
      value={value}
      title={title}
      disabled={pending}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-semibold transition-all active:scale-[0.97] disabled:opacity-60",
        size === "xs" ? "h-7 px-2.5 text-[11px]" : size === "sm" ? "h-8 px-3 text-[12px]" : "h-10 px-4 text-[13px]",
        variant === "primary" && "bg-brand text-white hover:bg-brand-600",
        variant === "dark" && "bg-ink text-white hover:bg-night-3",
        variant === "outline" && "border border-line bg-white text-ink hover:border-ink",
        variant === "ghost" && "text-muted hover:bg-mist hover:text-ink",
        variant === "danger" && "bg-sale/10 text-sale hover:bg-sale hover:text-white",
        variant === "ok" && "bg-ok/10 text-ok hover:bg-ok hover:text-white",
        className,
      )}
    >
      {pending && <Loader2 className="size-3.5 animate-spin" />}
      {children}
    </button>
  );
}

/** Two-step destructive button: first click arms it, second click submits. */
export function ConfirmButton({ children, confirmLabel = "Click again to confirm", className }: { children: React.ReactNode; confirmLabel?: string; className?: string }) {
  const [armed, setArmed] = useState(false);
  const { pending } = useFormStatus();
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3500);
    return () => clearTimeout(t);
  }, [armed]);
  const cls = cn(
    "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12px] font-semibold transition-all",
    armed ? "bg-sale text-white" : "text-sale hover:bg-sale/10",
    className,
  );
  if (!armed)
    return (
      <button type="button" onClick={() => setArmed(true)} className={cls}>
        {children}
      </button>
    );
  return (
    <button type="submit" disabled={pending} className={cls}>
      {pending && <Loader2 className="size-3.5 animate-spin" />}
      {confirmLabel}
    </button>
  );
}

/** <select> that submits its GET filter form as soon as it changes. */
export function AutoSubmitSelect({ className, children, ...p }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...p}
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
      className={cn("h-9 rounded-full border border-line bg-white px-3 pr-8 text-[13px] font-medium text-ink outline-none focus:border-brand", className)}
    >
      {children}
    </select>
  );
}
