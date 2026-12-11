"use client";

import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { useState, useTransition } from "react";
import { acceptInvite } from "../staff/actions";

export function InviteForm({ token }: { token: string }) {
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const r = await acceptInvite(undefined, fd); // redirects to /admin on success
          if (r && !r.ok) { setErr(r.message); toast({ kind: "error", title: r.message }); }
        });
      }}
    >
      <input type="hidden" name="token" value={token} />
      {err && <div role="alert" className="rounded-xl border border-sale/30 bg-sale/5 px-4 py-3 text-sm text-sale">{err}</div>}
      <Field label="Choose a password" htmlFor="inv-pw" hint="8+ characters with letters and a number."><Input id="inv-pw" name="password" type="password" autoComplete="new-password" required minLength={8} /></Field>
      <Field label="Type it again" htmlFor="inv-pw2"><Input id="inv-pw2" name="confirm" type="password" autoComplete="new-password" required minLength={8} /></Field>
      <Button type="submit" size="lg" className="w-full" disabled={pending} arrow>{pending ? "Setting up…" : "Open the console"}</Button>
    </form>
  );
}
