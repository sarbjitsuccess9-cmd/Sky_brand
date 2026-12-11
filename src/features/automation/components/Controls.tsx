"use client";

import { useActionState, useState, useTransition } from "react";
import { Check, Copy, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/features/admin/types";
import { rotateSecretAction, saveEndpointAction, type EndpointResult } from "../actions";

/** On/off switch bound to an admin action that takes (id|key, enabled). Rolls back when the server refuses. */
export function ActionSwitch({ action, fields, enabled, label, disabled }: { action: (p: ActionResult, fd: FormData) => Promise<ActionResult>; fields: Record<string, string>; enabled: boolean; label: string; disabled?: boolean }) {
  const [on, setOn] = useState(enabled);
  const [pending, start] = useTransition();
  const { toast } = useToast();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`${label}: ${on ? "on" : "off"}`}
      disabled={disabled || pending}
      onClick={() => {
        const next = !on;
        setOn(next);
        start(async () => {
          const fd = new FormData();
          for (const [k, v] of Object.entries(fields)) fd.set(k, v);
          fd.set("enabled", next ? "1" : "0");
          const r = await action(undefined, fd);
          if (r) toast({ kind: r.ok ? "success" : "error", title: r.message });
          if (r && !r.ok) setOn(!next);
        });
      }}
      className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50", on ? "bg-ok" : "bg-faint/50")}
    >
      <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", on ? "left-[22px]" : "left-0.5")} />
    </button>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" onClick={() => { void navigator.clipboard?.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }} className="inline-flex h-8 items-center gap-1 rounded-full border border-line bg-white px-3 text-[12px] font-semibold hover:border-ink">
      {done ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />} {done ? "Copied" : label}
    </button>
  );
}

function SecretBox({ secret }: { secret: string }) {
  return (
    <div className="mt-3 rounded-xl border border-warn/40 bg-warn/5 p-3" data-testid="secret-box">
      <p className="text-[12.5px] font-semibold text-ink">Signing secret — shown only now</p>
      <code className="mt-1 block break-all rounded-lg bg-white px-2.5 py-2 text-[12px]">{secret}</code>
      <div className="mt-2 flex items-center gap-3"><CopyButton text={secret} label="Copy secret" /><span className="text-[12px] text-muted">Receivers verify <code>X-Sky-Signature</code> with it.</span></div>
    </div>
  );
}

const input = "h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[13px] outline-none placeholder:text-faint focus:border-brand";

/** Add or edit a webhook endpoint. After creating, the signing secret is shown once. */
export function EndpointForm({ endpoint }: { endpoint?: { id: number; name: string; url: string; event_pattern: string; enabled: number } }) {
  const { toast } = useToast();
  const [state, action, pending] = useActionState(async (_p: EndpointResult | undefined, fd: FormData) => {
    const r = await saveEndpointAction(undefined, fd);
    if (r) toast({ kind: r.ok ? "success" : "error", title: r.message });
    return r;
  }, undefined);
  return (
    <form action={action} className="space-y-2">
      {endpoint && <input type="hidden" name="id" value={endpoint.id} />}
      <div className="grid gap-2 sm:grid-cols-2">
        <input name="name" required defaultValue={endpoint?.name} placeholder="Name (e.g. Accounting system)" className={input} aria-label="Name" />
        <input name="url" required defaultValue={endpoint?.url} placeholder="https://example.com/hooks/sky" className={input} aria-label="URL" type="url" />
      </div>
      <input name="event_pattern" defaultValue={endpoint?.event_pattern} placeholder="Send these events automatically (optional): order.*, user.registered — leave empty to use only from rules" className={input} aria-label="Events" />
      <div className="flex flex-wrap items-center gap-3">
        {endpoint && <label className="flex items-center gap-1.5 text-[13px]"><input type="checkbox" name="enabled" defaultChecked={endpoint.enabled === 1} className="size-4 accent-brand" /> On</label>}
        <button disabled={pending} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-4 text-[13px] font-semibold text-white disabled:opacity-60">{pending && <Loader2 className="size-3.5 animate-spin" />}{endpoint ? "Save" : "Add endpoint"}</button>
      </div>
      {state?.secret && <SecretBox secret={state.secret} />}
    </form>
  );
}

export function RotateSecret({ id }: { id: number }) {
  const { toast } = useToast();
  const [armed, setArmed] = useState(false);
  const [state, action, pending] = useActionState(async (_p: EndpointResult | undefined, fd: FormData) => {
    const r = await rotateSecretAction(undefined, fd);
    setArmed(false);
    if (r) toast({ kind: r.ok ? "success" : "error", title: r.message });
    return r;
  }, undefined);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      {armed ? <button disabled={pending} className="h-8 rounded-full bg-sale px-3 text-[12px] font-semibold text-white">Replace secret now</button> : <button type="button" onClick={() => setArmed(true)} className="h-8 rounded-full px-3 text-[12px] font-semibold text-muted hover:bg-mist">New secret…</button>}
      {state?.secret && <SecretBox secret={state.secret} />}
    </form>
  );
}
