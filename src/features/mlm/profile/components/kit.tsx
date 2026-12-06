"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { cn } from "@/lib/utils";
import type { ProfileState } from "../actions";

/** White card used for each settings block (sits on the dark member shell). */
export function Card({ title, note, children, className, id }: { title: string; note?: string; children: React.ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={cn("rounded-3xl bg-white p-5 text-ink sm:p-6", className)}>
      <h2 className="font-display text-xl font-bold">{title}</h2>
      {note && <p className="mb-4 mt-1 text-[13px] text-muted">{note}</p>}
      {!note && <div className="h-3" />}
      {children}
    </section>
  );
}

/** Save button + result toasts (success / error slide in via the shared Toast kit). Password errors are shown in the password dialog instead. */
export function SaveRow({ pending, state, label = "Save", extra }: { pending: boolean; state: ProfileState; label?: string; extra?: React.ReactNode }) {
  const { toast } = useToast();
  useEffect(() => {
    if (state?.ok && state.message) toast({ kind: "success", title: state.message });
    else if (state?.error && !state.needsPassword) toast({ kind: "error", title: "That didn't save", body: state.error });
  }, [state, toast]);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : label}
      </Button>
      {extra}
    </div>
  );
}

/** A switch + title + hint row. Renders `name` as a hidden "1"/"0" form value. */
export function SwitchRow({ label, hint, checked, onChange, name }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; name?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="text-[14px] font-semibold">{label}</p>
        {hint && <p className="text-[12.5px] text-muted">{hint}</p>}
      </div>
      <LiquidToggle checked={checked} onChange={onChange} label={label} name={name} className="shrink-0" />
    </div>
  );
}
