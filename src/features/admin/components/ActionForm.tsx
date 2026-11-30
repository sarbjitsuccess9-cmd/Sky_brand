"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import type { ActionResult } from "../types";

type Action = (prev: ActionResult, fd: FormData) => Promise<ActionResult>;

const PendingCtx = createContext(false);

/**
 * <form> bound to an admin server action; shows a toast with the result.
 * The toast fires from the action itself (not an effect) so it still shows when the row disappears after
 * revalidation (e.g. approving a document on the "pending" tab). Submitting through a transition instead of
 * the `action` prop keeps typed values when the server rejects the input (React resets `action` forms).
 */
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
  const { toast } = useToast();
  const ref = useRef<HTMLFormElement>(null);
  const [, formAction, pending] = useActionState(async (prev: ActionResult, fd: FormData) => {
    const r = await action(prev, fd);
    if (r) {
      toast({ kind: r.ok ? "success" : "error", title: r.message });
      if (r.ok) {
        if (resetOnSuccess) ref.current?.reset();
        onSuccess?.();
      }
    }
    return r;
  }, undefined);
  return (
    <form
      ref={ref}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => formAction(fd));
      }}
    >
      <PendingCtx.Provider value={pending}>{children}</PendingCtx.Provider>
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
  const { pending: formPending } = useFormStatus();
  const pending = useContext(PendingCtx) || formPending;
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
  const { pending: formPending } = useFormStatus();
  const pending = useContext(PendingCtx) || formPending;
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
