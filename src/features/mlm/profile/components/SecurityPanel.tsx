"use client";

import { useActionState, useState, useTransition } from "react";
import { KeyRound, LogOut, Mail, MonitorSmartphone } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Field, FormError, Input } from "@/components/ui/Form";
import { Sheet } from "@/components/ui/Interactive";
import { Badge } from "@/components/ui/Bits";
import { changePasswordAction, confirmEmailAction, requestEmailCodeAction, requestPasswordCodeAction, revokeDeviceAction, signOutAllAction, signOutOthersAction, type ProfileState } from "../actions";
import type { MemberProfile } from "../queries";
import type { DeviceRow } from "../sessions";
import { Card } from "./kit";

const ago = (s: string) => {
  const t = Date.parse(s.replace(" ", "T"));
  if (!t) return "";
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  return m < 2 ? "just now" : m < 90 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};

export function SecurityPanel({ p, devices }: { p: MemberProfile; devices: DeviceRow[] }) {
  const [sheet, setSheet] = useState<null | "password" | "email">(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<ProfileState>) =>
    start(async () => {
      const r = await fn();
      setMsg(r?.error ?? r?.message ?? null);
    });
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Sign-in & security" note="Changing your password or email needs a 6-digit code we email you. Codes work once, for 10 minutes.">
        <ul className="divide-y divide-line">
          <li className="flex items-center justify-between gap-3 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-mist"><KeyRound className="size-4.5" /></span>
              <div>
                <p className="text-[14px] font-semibold">Password</p>
                <p className="text-[12.5px] text-muted">Forgot it? Change it here with an email code.</p>
              </div>
            </div>
            <Button size="sm" variant="outline" onClick={() => setSheet("password")}>Change</Button>
          </li>
          <li className="flex items-center justify-between gap-3 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-mist"><Mail className="size-4.5" /></span>
              <div className="min-w-0">
                <p className="text-[14px] font-semibold">Email</p>
                <p className="truncate text-[12.5px] text-muted">{p.email ?? "No email yet"}</p>
              </div>
            </div>
            <Button size="sm" variant="outline" onClick={() => setSheet("email")}>{p.email ? "Change" : "Add"}</Button>
          </li>
        </ul>
      </Card>

      <Card title="Where you're signed in" note="Sign out any device you don't recognise.">
        <ul className="divide-y divide-line">
          {devices.length === 0 && <li className="py-3 text-[13px] text-muted">Your devices appear here after your next page visit.</li>}
          {devices.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <MonitorSmartphone className="size-5 shrink-0 text-muted" />
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold">
                    {d.label} {d.current && <Badge tone="ok" className="ml-1">This device</Badge>}
                  </p>
                  <p className="truncate text-[12.5px] text-muted">{[d.ip, `active ${ago(d.lastSeenAt)}`].filter(Boolean).join(" · ")}</p>
                </div>
              </div>
              {!d.current && (
                <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => revokeDeviceAction(d.id))}>
                  Sign out
                </Button>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={pending || devices.length < 2} onClick={() => run(signOutOthersAction)}>
            Sign out other devices
          </Button>
          <form action={signOutAllAction}>
            <Button size="sm" variant="danger" type="submit">
              <LogOut className="size-4" /> Sign out everywhere
            </Button>
          </form>
        </div>
        {msg && <p className="mt-3 text-[13px] font-semibold text-brand" role="status">{msg}</p>}
      </Card>

      <Sheet open={sheet === "password"} onClose={() => setSheet(null)} title="Change your password">
        <PasswordFlow onDone={() => setSheet(null)} />
      </Sheet>
      <Sheet open={sheet === "email"} onClose={() => setSheet(null)} title={p.email ? "Change your email" : "Add your email"}>
        <EmailFlow onDone={() => setSheet(null)} />
      </Sheet>
    </div>
  );
}

export function PasswordFlow({ onDone }: { onDone: () => void }) {
  const [sent, setSent] = useState<ProfileState>();
  const [pending, start] = useTransition();
  const [state, action, saving] = useActionState(changePasswordAction, undefined);
  const [f, setF] = useState({ current_password: "", code: "", password: "", confirm: "" }); // controlled: a wrong code must not wipe the new password
  const bind = (k: keyof typeof f) => ({ name: k, value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value }) });
  if (state?.ok)
    return (
      <div className="space-y-4 p-5">
        <p className="rounded-2xl bg-ok/10 p-4 text-[14px] font-semibold text-ok" role="status">{state.message}</p>
        <Button onClick={onDone}>Done</Button>
      </div>
    );
  return (
    <div className="space-y-4 p-5">
      {!sent?.ok ? (
        <>
          <p className="text-[14px] text-muted">We&apos;ll email a 6-digit code to the address on your account. You&apos;ll enter it together with your current password.</p>
          <FormError message={sent?.error} />
          <Button disabled={pending} onClick={() => start(async () => setSent(await requestPasswordCodeAction()))}>
            {pending ? "Sending…" : "Email me a code"}
          </Button>
        </>
      ) : (
        <form action={action} className="space-y-3">
          <p className="rounded-2xl bg-mist p-3 text-[13px]" role="status">{sent.message}</p>
          {sent.devNote && <p className="text-[12px] text-faint">{sent.devNote}</p>}
          <FormError message={state?.error} />
          <Field label="Current password" htmlFor="pw-cur">
            <Input id="pw-cur" {...bind("current_password")} type="password" autoComplete="current-password" required />
          </Field>
          <Field label="6-digit code" htmlFor="pw-code">
            <Input id="pw-code" {...bind("code")} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required placeholder="123456" />
          </Field>
          <Field label="New password" htmlFor="pw-new" hint="At least 8 characters.">
            <Input id="pw-new" {...bind("password")} type="password" autoComplete="new-password" minLength={8} required />
          </Field>
          <Field label="Repeat new password" htmlFor="pw-rep">
            <Input id="pw-rep" {...bind("confirm")} type="password" autoComplete="new-password" minLength={8} required />
          </Field>
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={saving}>{saving ? "Changing…" : "Change password"}</Button>
            <button type="button" className="text-[13px] font-semibold text-brand" disabled={pending} onClick={() => start(async () => setSent(await requestPasswordCodeAction()))}>
              Resend code
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export function EmailFlow({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [asked, requestAction, asking] = useActionState(requestEmailCodeAction, undefined);
  const [state, confirmAction, saving] = useActionState(confirmEmailAction, undefined);
  if (state?.ok)
    return (
      <div className="space-y-4 p-5">
        <p className="rounded-2xl bg-ok/10 p-4 text-[14px] font-semibold text-ok" role="status">{state.message}</p>
        <Button onClick={onDone}>Done</Button>
      </div>
    );
  return (
    <div className="space-y-4 p-5">
      <form action={requestAction} className="space-y-3">
        <p className="text-[14px] text-muted">We&apos;ll send a code to the new address to prove it&apos;s yours.</p>
        <Field label="New email" htmlFor="em-new">
          <Input id="em-new" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <FormError message={asked?.error} />
        <Button type="submit" variant={asked?.ok ? "outline" : "primary"} disabled={asking}>{asking ? "Sending…" : asked?.ok ? "Resend code" : "Send code"}</Button>
      </form>
      {asked?.ok && (
        <form action={confirmAction} className="space-y-3 border-t border-line pt-4">
          <p className="rounded-2xl bg-mist p-3 text-[13px]" role="status">{asked.message}</p>
          {asked.devNote && <p className="text-[12px] text-faint">{asked.devNote}</p>}
          <input type="hidden" name="email" value={email} />
          <FormError message={state?.error} />
          <Field label="6-digit code" htmlFor="em-code">
            <Input id="em-code" name="code" defaultValue="" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required placeholder="123456" />
          </Field>
          <Button type="submit" disabled={saving}>{saving ? "Confirming…" : "Confirm new email"}</Button>
        </form>
      )}
    </div>
  );
}
