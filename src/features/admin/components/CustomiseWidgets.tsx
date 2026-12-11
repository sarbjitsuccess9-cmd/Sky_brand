"use client";

import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { saveMyWidgets } from "../staff/actions";
import { ActionForm, SubmitButton } from "./ActionForm";

/** "Customise" popover on the dashboard: tick the cards you want to see. Saved per staff member. */
export function CustomiseWidgets({ widgets, hidden }: { widgets: { id: string; title: string }[]; hidden: string[] }) {
  const [open, setOpen] = useState(false);
  const [off, setOff] = useState<string[]>(hidden);
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink">
        <SlidersHorizontal className="size-4" /> Customise
      </button>
      {open && (
        <div className="absolute left-0 top-12 z-40 w-[min(320px,calc(100vw-32px))] sm:left-auto sm:right-0 rounded-2xl border border-line bg-white p-4 shadow-lift">
          <p className="mb-2 text-sm font-semibold">Cards on your dashboard</p>
          <ActionForm action={saveMyWidgets} onSuccess={() => setOpen(false)}>
            <ul className="mb-3 max-h-64 space-y-1 overflow-y-auto">
              {widgets.map((w) => (
                <li key={w.id}>
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] hover:bg-mist">
                    <input type="checkbox" checked={!off.includes(w.id)} onChange={(e) => setOff((o) => (e.target.checked ? o.filter((x) => x !== w.id) : [...o, w.id]))} className="size-4 accent-brand" />
                    {w.title}
                  </label>
                  {off.includes(w.id) && <input type="hidden" name="hidden" value={w.id} />}
                </li>
              ))}
            </ul>
            <SubmitButton size="sm">Save</SubmitButton>
          </ActionForm>
        </div>
      )}
    </div>
  );
}
