"use client";

import { useActionState, useCallback, useEffect, useRef } from "react";
import { useToast } from "@/components/ui/Toast";
import type { ActionState } from "../types";

/** React 19 clears a form once its action finishes. When the server says "no", put back what the person typed
 *  (a long job description or a CV must never be lost to a typo). Passwords are never restored. */
function restore(form: HTMLFormElement, snap: FormData) {
  for (const [k, v] of snap.entries()) {
    const els = Array.from(form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(`[name="${CSS.escape(k)}"]`));
    for (const el of els) {
      if (el instanceof HTMLInputElement) {
        if (el.type === "hidden" || el.type === "password") continue;
        if (el.type === "file") {
          if (v instanceof File && v.size > 0) {
            try { const dt = new DataTransfer(); dt.items.add(v); el.files = dt.files; el.dispatchEvent(new Event("change", { bubbles: true })); } catch { /* browser refused: person re-attaches */ }
          }
        } else if (el.type === "checkbox") el.checked = true;
        else if (el.type === "radio") el.checked = el.value === v;
        else if (typeof v === "string") el.value = v;
      } else if (typeof v === "string") el.value = v;
    }
  }
}

/** Server action → form state + a toast with the result. Returns [state, formAction, pending]. */
export function useAct(action: (p: ActionState, fd: FormData) => Promise<ActionState>, onOk?: (r: NonNullable<ActionState>) => void) {
  const { toast } = useToast();
  const snap = useRef<{ form: HTMLFormElement | null; fd: FormData | null }>({ form: null, fd: null });
  const [state, dispatch, pending] = useActionState(async (prev: ActionState, fd: FormData) => {
    const r = await action(prev, fd);
    if (r) {
      toast({ kind: r.ok ? "success" : "error", title: (r.ok ? r.message : r.error) ?? (r.ok ? "Done" : "Something went wrong") });
      if (r.ok) onOk?.(r);
    }
    return r;
  }, undefined);
  const wrapped = useCallback((fd: FormData) => {
    const a = document.activeElement;
    snap.current = { form: a instanceof HTMLElement ? a.closest("form") : null, fd };
    return dispatch(fd);
  }, [dispatch]);
  useEffect(() => {
    if (state && !state.ok && snap.current.form && snap.current.fd && snap.current.form.isConnected) restore(snap.current.form, snap.current.fd);
  }, [state]);
  return [state, wrapped, pending] as const;
}
