"use client";

import { useActionState, useState } from "react";
import { BadgeCheck, CircleAlert, Copy, KeyRound, ShieldCheck, Star } from "lucide-react";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { useToast } from "@/components/ui/Toast";
import { Input, Label } from "@/components/ui/Form";
import { Button } from "@/components/ui/Button";
import { CallbackButton, LiveChatButton } from "@/features/support/components/SupportActions";
import { SubmitButton, useActionToast } from "@/features/engine/shared/client";
import type { ActionResult } from "@/features/engine/shared/context";
import { disconnectGatewayAction, saveGatewayAction, setDefaultGatewayAction, verifyGatewayAction } from "../actions";
import { GATEWAYS, type GatewayView } from "../types";
import { cn } from "@/lib/utils";

function StatusBadge({ v }: { v?: GatewayView }) {
  if (!v) return <span className="rounded-full bg-mist px-2.5 py-1 text-[11px] font-semibold text-muted">Not connected</span>;
  if (v.status === "verified") return <span className="inline-flex items-center gap-1 rounded-full bg-ok/10 px-2.5 py-1 text-[11px] font-semibold text-ok"><BadgeCheck className="size-3.5" /> Connected · verified</span>;
  if (v.status === "invalid") return <span className="inline-flex items-center gap-1 rounded-full bg-sale/10 px-2.5 py-1 text-[11px] font-semibold text-sale"><CircleAlert className="size-3.5" /> Keys rejected</span>;
  return <span className="inline-flex items-center gap-1 rounded-full bg-gold/15 px-2.5 py-1 text-[11px] font-semibold text-ink"><CircleAlert className="size-3.5" /> Saved — not verified</span>;
}

function MiniAction({ action, gateway, label, icon, danger }: { action: (p: ActionResult, fd: FormData) => Promise<ActionResult>; gateway: string; label: string; icon?: React.ReactNode; danger?: boolean }) {
  const [state, run, pending] = useActionState(action, undefined);
  useActionToast(state);
  return (
    <form action={run}>
      <input type="hidden" name="gateway" value={gateway} />
      <Button type="submit" variant={danger ? "ghost" : "outline"} size="sm" disabled={pending} className={danger ? "text-sale" : undefined}>
        {icon} {pending ? "…" : label}
      </Button>
    </form>
  );
}

function GatewayCard({ meta, view, origin }: { meta: (typeof GATEWAYS)[number]; view?: GatewayView; origin: string }) {
  const [state, save] = useActionState(saveGatewayAction, undefined);
  const [live, setLive] = useState(view?.mode === "live");
  const [editing, setEditing] = useState(!view);
  const { toast } = useToast();
  useActionToast(state, () => setEditing(false));
  const hook = view ? `${origin}/api/gateways/${meta.id}/webhook?k=${view.webhookToken}` : null;

  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-white">
      <div className="h-1.5" style={{ background: meta.accent }} />
      <div className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 font-display text-[18px] font-bold tracking-tight">
              {meta.name}
              {view?.isDefault && <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-semibold text-brand"><Star className="size-3" /> Default</span>}
            </h2>
            <p className="mt-0.5 max-w-md text-[13px] text-muted">{meta.blurb}</p>
          </div>
          <StatusBadge v={view} />
        </div>

        {view && !editing && (
          <div className="mt-4 space-y-3">
            <dl className="grid gap-2 rounded-xl bg-mist p-3 text-[13px] sm:grid-cols-3">
              <div><dt className="text-faint">{meta.keyLabel}</dt><dd className="font-mono font-semibold">{view.keyMasked}</dd></div>
              <div><dt className="text-faint">Secret</dt><dd className="font-mono font-semibold">{view.secretMasked}</dd></div>
              <div><dt className="text-faint">Mode</dt><dd className="font-semibold">{view.mode === "live" ? "Live — real money" : "Test"}</dd></div>
            </dl>
            {view.lastError && view.status !== "verified" && <p className="text-[12.5px] text-muted">{view.lastError}</p>}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditing(true)}><KeyRound className="size-4" /> Update keys</Button>
              <MiniAction action={verifyGatewayAction} gateway={meta.id} label="Verify keys" icon={<ShieldCheck className="size-4" />} />
              {!view.isDefault && <MiniAction action={setDefaultGatewayAction} gateway={meta.id} label="Make default" icon={<Star className="size-4" />} />}
              <MiniAction action={disconnectGatewayAction} gateway={meta.id} label="Disconnect" danger />
            </div>
            {hook && (
              <div className="rounded-xl border border-line p-3">
                <p className="text-[12.5px] font-semibold">Webhook URL</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded-lg bg-mist px-2.5 py-1.5 text-[12px]">{hook}</code>
                  <Button type="button" variant="outline" size="sm" aria-label="Copy webhook URL" onClick={async () => { try { await navigator.clipboard.writeText(hook); toast({ kind: "success", title: "Webhook URL copied" }); } catch { toast({ kind: "error", title: "Couldn't copy" }); } }}><Copy className="size-4" /></Button>
                </div>
                <p className="mt-1.5 text-[12px] text-muted">{meta.webhookNote}</p>
              </div>
            )}
          </div>
        )}

        {editing && (
          <form action={save} className="mt-4 space-y-3" autoComplete="off">
            <input type="hidden" name="gateway" value={meta.id} />
            <input type="hidden" name="mode" value={live ? "live" : "test"} />
            <div className="flex items-center justify-between gap-3 rounded-xl bg-mist px-3.5 py-2.5">
              <div>
                <p className="text-[13.5px] font-semibold">{live ? "Live mode" : "Test mode"}</p>
                <p className="text-[12px] text-muted">{live ? "Customers pay real money." : "Practice payments only — switch to live when you're ready."}</p>
              </div>
              <LiquidToggle checked={live} onChange={setLive} label="Live mode" />
            </div>
            {meta.fields.map((f) => (
              <div key={f.name}>
                <Label htmlFor={`${meta.id}-${f.name}`}>{f.label}{f.optional && <span className="font-normal text-faint"> · optional</span>}</Label>
                <Input
                  id={`${meta.id}-${f.name}`}
                  name={f.name}
                  type={f.secret ? "password" : "text"}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={f.secret && view ? "Leave blank to keep the saved one" : f.placeholder}
                  defaultValue={f.name === "website" ? (view?.website ?? "") : undefined}
                  required={!f.optional && !(f.secret && view)}
                />
                {f.hint && <p className="mt-1 text-[12px] text-muted">{f.hint}</p>}
              </div>
            ))}
            {state?.error && <p className="rounded-lg bg-sale/10 px-3 py-2 text-[13px] text-sale">{state.error}</p>}
            <div className="flex flex-wrap gap-2">
              <SubmitButton>Save &amp; verify</SubmitButton>
              {view && <Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>}
            </div>
            <p className="text-[12px] text-faint">Your secret is encrypted before it is stored and is never shown again.</p>
          </form>
        )}

        <div className={cn("mt-5 rounded-xl border border-dashed border-line p-4", view && "bg-mist/50")}>
          <p className="text-[13.5px] font-semibold">Don&apos;t have a {meta.name} account yet?</p>
          <p className="mt-0.5 text-[12.5px] text-muted">Our representative will call you, or chat with us now — we&apos;ll help you open one in a day or two.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <CallbackButton topic={`gateway:${meta.id}`} context={`Wants to open a ${meta.name} account`} label="Call me back" />
            <LiveChatButton topic={`gateway:${meta.id}`} context={`Wants to open a ${meta.name} account`} label="Start a chat" variant="outline" />
          </div>
        </div>
      </div>
    </section>
  );
}

export function GatewayCards({ views, origin }: { views: GatewayView[]; origin: string }) {
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      {GATEWAYS.map((g) => (
        <GatewayCard key={g.id} meta={g} view={views.find((v) => v.gateway === g.id)} origin={origin} />
      ))}
    </div>
  );
}
