"use client";

import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { createCustomAction } from "../actions";

const input = "h-9 rounded-xl border border-line bg-white px-3 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";

export function NewCustomForm() {
  return (
    <ActionForm action={createCustomAction} className="flex flex-wrap items-center gap-2">
      <input name="title" required minLength={3} maxLength={120} placeholder="Name, e.g. Festive banner style" className={`${input} min-w-[240px] flex-1`} />
      <select name="lang" className={input} defaultValue="css"><option value="css">CSS</option><option value="json">JSON</option></select>
      <input name="description" maxLength={400} placeholder="What is it for? (optional)" className={`${input} min-w-[200px] flex-1`} />
      <SubmitButton size="sm">Create</SubmitButton>
    </ActionForm>
  );
}
