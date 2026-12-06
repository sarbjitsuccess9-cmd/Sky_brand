"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Eye, EyeOff, Lock } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Form";
import { Sheet } from "@/components/ui/Interactive";
import type { ProfileState } from "../actions";

/** "Verify your password" step. `ask()` opens the dialog and resolves with the typed password (or null when cancelled).
 *  The password is only ever sent to a server action, which checks it again on the server; this dialog is not the security. */
export function usePasswordPrompt() {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const [show, setShow] = useState(false);
  const resolver = useRef<((v: string | null) => void) | null>(null);

  const ask = useCallback((err?: string) => {
    setError(err ?? null);
    setValue("");
    setShow(false);
    setOpen(true);
    return new Promise<string | null>((res) => {
      resolver.current = res;
    });
  }, []);
  const close = (v: string | null) => {
    setOpen(false);
    resolver.current?.(v);
    resolver.current = null;
  };

  const modal = (
    <Sheet open={open} onClose={() => close(null)} title="Verify your password">
      <form
        className="space-y-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (value) close(value);
          else setError("Enter your current password.");
        }}
      >
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand/10 text-brand">
            <Lock className="size-5" />
          </span>
          <p className="text-[14px] text-muted">For your security, confirm it&apos;s you before this change is saved.</p>
        </div>
        <div className="relative">
          <Input type={show ? "text" : "password"} autoFocus autoComplete="current-password" placeholder="Current password" value={value} onChange={(e) => setValue(e.target.value)} className="pr-11" aria-label="Current password" />
          <button type="button" onClick={() => setShow(!show)} className="absolute right-1.5 top-1.5 grid size-8 place-items-center rounded-full text-muted hover:bg-mist" aria-label={show ? "Hide password" : "Show password"}>
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        {error && <p className="text-[13px] font-medium text-sale" role="alert">{error}</p>}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => close(null)}>
            Cancel
          </Button>
          <Button type="submit">Confirm</Button>
        </div>
      </form>
    </Sheet>
  );
  return { ask, modal };
}

/** A <form> whose submit first asks for the current password, then runs `dispatch` (from useActionState) with it as `confirm_password`.
 *  It dispatches by hand inside a transition, so React does not wipe the typed values when a save fails.
 *  A wrong password comes back as state.needsPassword and re-opens the dialog with the message. */
export function GatedForm({ dispatch, state, children, className, formRef }: { dispatch: (fd: FormData) => void; state: ProfileState; children: React.ReactNode; className?: string; formRef?: React.RefObject<HTMLFormElement | null> }) {
  const own = useRef<HTMLFormElement>(null);
  const ref = formRef ?? own;
  const pending = useRef<FormData | null>(null);
  const [, start] = useTransition();
  const { ask, modal } = usePasswordPrompt();
  const run = useCallback(
    async (err?: string) => {
      const fd = pending.current;
      const pw = fd ? await ask(err) : null;
      if (!fd || !pw) return;
      fd.set("confirm_password", pw);
      start(() => dispatch(fd));
    },
    [ask, dispatch],
  );
  useEffect(() => {
    if (state?.needsPassword && state.error) void run(state.error);
  }, [state, run]);
  return (
    <>
      <form
        ref={ref}
        className={className}
        onSubmit={(e) => {
          e.preventDefault();
          pending.current = new FormData(e.currentTarget);
          void run();
        }}
      >
        {children}
      </form>
      {modal}
    </>
  );
}
