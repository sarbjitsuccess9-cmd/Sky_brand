"use client";

import { Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/Form";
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

export function SaveRow({ pending, state, label = "Save" }: { pending: boolean; state: ProfileState; label?: string }) {
  return (
    <div className="space-y-3">
      <FormError message={state?.error} />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : label}
        </Button>
        {state?.ok && (
          <span className="flex items-center gap-1 text-[13px] font-semibold text-ok" role="status">
            <Check className="size-4" /> {state.message}
          </span>
        )}
      </div>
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
