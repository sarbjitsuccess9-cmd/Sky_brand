"use client";

import { useState } from "react";
import { KeyRound, MailPlus } from "lucide-react";
import { Field, Input, Select } from "@/components/ui/Form";
import { cn } from "@/lib/utils";
import { createStaff } from "../staff/actions";
import { ActionForm, SubmitButton } from "./ActionForm";

/** "Add a staff member": name, e-mail, mobile, role, then either an invite link they use to choose a password, or a password you set. */
export function CreateStaffForm({ roles }: { roles: { id: number; name: string; description: string | null }[] }) {
  const [mode, setMode] = useState<"invite" | "password">("invite");
  const [role, setRole] = useState(roles[0]?.id ?? 0);
  const desc = roles.find((r) => r.id === Number(role))?.description;
  return (
    <ActionForm action={createStaff} className="grid gap-4 sm:grid-cols-2">
      <Field label="Full name" htmlFor="cs-name"><Input id="cs-name" name="name" required placeholder="Asha Verma" /></Field>
      <Field label="Work e-mail" htmlFor="cs-email"><Input id="cs-email" name="email" type="email" required placeholder="asha@skybrand.in" autoComplete="off" /></Field>
      <Field label="Mobile" htmlFor="cs-mobile" hint="Used to find them in search and for urgent calls."><Input id="cs-mobile" name="mobile" inputMode="tel" placeholder="98xxxxxx10" /></Field>
      <Field label="Job title (optional)" htmlFor="cs-title"><Input id="cs-title" name="job_title" placeholder="Support lead" /></Field>
      <Field label="Role" htmlFor="cs-role" hint={desc ?? undefined} className="sm:col-span-2">
        <Select id="cs-role" name="role_id" value={role} onChange={(e) => setRole(Number(e.target.value))}>
          {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </Select>
      </Field>
      <div className="sm:col-span-2">
        <p className="mb-1.5 text-[13px] font-medium">How do they get in?</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {([["invite", MailPlus, "Send an invite", "They open a link and choose their own password (valid 7 days)."], ["password", KeyRound, "Set a password now", "You choose it and tell them. They can be forced to change it."]] as const).map(([k, Icon, t, d]) => (
            <label key={k} className={cn("flex cursor-pointer gap-3 rounded-xl border p-3 transition", mode === k ? "border-brand bg-brand-50" : "border-line hover:border-ink/30")}>
              <input type="radio" name="mode" value={k} checked={mode === k} onChange={() => setMode(k)} className="mt-1 accent-brand" />
              <span><span className="flex items-center gap-1.5 text-[13px] font-semibold"><Icon className="size-4" />{t}</span><span className="block text-[12px] text-muted">{d}</span></span>
            </label>
          ))}
        </div>
      </div>
      {mode === "password" && (
        <>
          <Field label="Password" htmlFor="cs-pw" hint="8+ characters with letters and a number."><Input id="cs-pw" name="password" type="text" autoComplete="new-password" minLength={8} /></Field>
          <label className="flex items-center gap-2 self-end pb-3 text-[13px]"><input type="checkbox" name="must_reset" value="1" defaultChecked className="size-4 accent-brand" /> Ask them to choose a new one at first sign-in</label>
        </>
      )}
      <div className="sm:col-span-2"><SubmitButton>{mode === "invite" ? "Create and get invite link" : "Create staff member"}</SubmitButton></div>
    </ActionForm>
  );
}
