"use client";

import { useActionState, useState } from "react";
import { CheckCircle2, ExternalLink, Link2, PhoneCall, Store } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { CallbackButton, LiveChatButton } from "@/features/support/components/SupportActions";
import { connectPlatformAction, disconnectPlatformAction, requestPlatformHelpAction } from "../actions";
import { useResultToast } from "./hooks";
import { pill, skin, type Skin } from "./skin";
import type { Platform } from "../queries";
import { cn } from "@/lib/utils";

const E = skin("engine"); // the drawer is portaled outside the shell → always the Engine look

/** Selling platforms: connect with the store link when you have one, otherwise a representative helps you open one. */
export function PlatformGrid({ platforms, skin: s, phone }: { platforms: Platform[]; skin: Skin; phone: string }) {
  const S = skin(s);
  const [open, setOpen] = useState<Platform | null>(null);
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {platforms.map((p) => (
          <div key={p.slug} className={cn("relative overflow-hidden p-4 transition hover:-translate-y-0.5 hover:shadow-card", S.card, p.status === "connected" && "ring-1 ring-ok/40")}>
            <div className="flex items-start justify-between gap-2">
              <span className={cn("grid size-11 place-items-center rounded-2xl bg-gradient-to-br font-display text-lg font-extrabold text-white", p.color ?? "from-ink to-night-3")}>{p.name.slice(0, 1)}</span>
              {p.status === "connected" ? (
                <span className={pill("ok")}><CheckCircle2 className="size-3" /> Live</span>
              ) : p.status === "setup_requested" ? (
                <span className={pill("warn")}>Setup requested</span>
              ) : (
                <span className={pill("muted")}>Not connected</span>
              )}
            </div>
            <p className="mt-3 text-[15px] font-semibold">{p.name}</p>
            <p className={cn("min-h-[34px] text-[12px] leading-snug", S.muted)}>
              {p.status === "connected" && p.store_url ? (
                <a href={p.store_url} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 truncate underline-offset-2 hover:underline">
                  <span className="truncate">{p.store_url.replace(/^https?:\/\//, "")}</span> <ExternalLink className="size-3 shrink-0" />
                </a>
              ) : p.status === "setup_requested" ? (
                "A representative will call you to set it up."
              ) : (
                p.blurb
              )}
            </p>
            <div className="mt-3 flex items-center gap-2">
              <button type="button" onClick={() => setOpen(p)} className={S.btn(p.status === "connected" ? "outline" : "dark", "sm")}>
                {p.status === "connected" ? "Manage" : "Connect"}
              </button>
              {p.status === "connected" && (
                <form action={disconnectPlatformAction}>
                  <input type="hidden" name="platform" value={p.slug} />
                  <button className={cn("text-[12px] font-semibold hover:text-sale", S.muted)}>Disconnect</button>
                </form>
              )}
            </div>
          </div>
        ))}
      </div>
      <Sheet open={!!open} onClose={() => setOpen(null)} title={open ? `Connect ${open.name}` : ""}>
        {open && <ConnectBody key={open.slug} p={open} phone={phone} onDone={() => setOpen(null)} />}
      </Sheet>
    </>
  );
}

function ConnectBody({ p, phone, onDone }: { p: Platform; phone: string; onDone: () => void }) {
  const [mode, setMode] = useState<"have" | "need">(p.status === "setup_requested" ? "need" : "have");
  const [s1, a1, pend1] = useActionState(connectPlatformAction, undefined);
  const [s2, a2, pend2] = useActionState(requestPlatformHelpAction, undefined);
  useResultToast(s1, onDone);
  useResultToast(s2, onDone);
  return (
    <div className="space-y-5 p-5">
      <div className="grid grid-cols-2 gap-1 rounded-full bg-mist p-1 text-[13px] font-semibold">
        {([["have", "I have a store"], ["need", "I don't have one"]] as const).map(([k, label]) => (
          <button key={k} type="button" onClick={() => setMode(k)} className={cn("rounded-full py-2 transition", mode === k ? "bg-white shadow-card" : "text-muted")}>
            {label}
          </button>
        ))}
      </div>

      {mode === "have" ? (
        <form action={a1} className="space-y-4">
          <input type="hidden" name="platform" value={p.slug} />
          <p className="text-[13px] text-muted">Paste the public link to your {p.name} store. We check it, show it as live, and keep your catalogue and orders in step.</p>
          <label className="block">
            <span className={E.label}>Your {p.name} store link</span>
            <input name="store_url" required defaultValue={p.store_url ?? ""} placeholder={p.slug === "instagram" ? "https://instagram.com/yourbrand" : "https://…"} className={E.input} />
          </label>
          <button disabled={pend1} className={E.btn("primary", "md", "w-full")}>
            <Link2 className="mr-2 size-4" /> {p.status === "connected" ? "Update link" : `Connect ${p.name}`}
          </button>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="rounded-2xl bg-brand-50 p-4 text-[13.5px]">
            <p className="font-semibold">No store on {p.name} yet? We&apos;ll open it with you.</p>
            <p className="mt-1 text-muted">A Sky representative creates and sets it up while you watch — chat now or get a call.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <LiveChatButton topic={`platform:${p.slug}`} label="Live chat" className="h-10 px-4 text-[13px]" />
              <CallbackButton topic={`platform:${p.slug}`} label="Call me" className="h-10 px-4 text-[13px]" />
            </div>
          </div>
          <form action={a2} className="space-y-3">
            <input type="hidden" name="platform" value={p.slug} />
            <p className="text-[12.5px] text-muted">Or leave your number and we&apos;ll ring you:</p>
            <label className="block">
              <span className={E.label}>Phone</span>
              <input name="phone" required defaultValue={phone} className={E.input} />
            </label>
            <label className="block">
              <span className={E.label}>What do you sell? (optional)</span>
              <textarea name="note" rows={2} className={E.textarea} />
            </label>
            <button disabled={pend2} className={E.btn("dark", "md", "w-full")}>
              <PhoneCall className="mr-2 size-4" /> {p.status === "setup_requested" ? "Update request" : "Ask a representative"}
            </button>
          </form>
        </div>
      )}
      <p className="flex items-center gap-2 text-[11.5px] text-faint">
        <Store className="size-3.5" /> Your link is only used to show your store on Sky Brand.
      </p>
    </div>
  );
}
