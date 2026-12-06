"use client";

import { useState, useTransition } from "react";
import { EyeOff, Loader2, PhoneOff } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { cn } from "@/lib/utils";
import { themeFor, type Host } from "@/features/supply/components/theme";
import { savePrivacyAction } from "../actions";
import type { Prefs, Visibility } from "../prefs";

const LEVELS: { v: Visibility; title: string; body: string }[] = [
  { v: "hidden", title: "Hidden", body: "Not listed anywhere. Customers and other businesses reach you only through your own link." },
  { v: "members_only", title: "Signed-in shoppers", body: "Listed for signed-in customers. Never shown to other businesses or on marketing pages." },
  { v: "public", title: "Public", body: "Listed in store directories, the home page and the supply network. Other businesses can find and message you." },
];

/** Your privacy: who can find you, whether your storefront prints your phone, urgent calls. Business-to-business contact is always chat. */
export function PrivacySettings({ initial, host = "engine", showDownline = false }: { initial: Prefs; host?: Host; showDownline?: boolean }) {
  const t = themeFor(host);
  const { toast } = useToast();
  const [p, setP] = useState(initial);
  const [pending, start] = useTransition();
  const save = (next: Prefs) => {
    setP(next);
    start(async () => {
      const r = await savePrivacyAction(next);
      toast({ kind: r.ok ? "success" : "error", title: r.ok ? "Saved" : "Couldn't save", body: r.ok ? undefined : r.error });
    });
  };
  const Row = ({ k, title, body }: { k: "public_contact" | "urgent_calls" | "allow_downline_contact"; title: string; body: string }) => (
    <div className="flex items-start justify-between gap-4 py-3">
      <div>
        <p className="text-[14px] font-semibold">{title}</p>
        <p className={cn("text-[12.5px]", t.muted)}>{body}</p>
      </div>
      <LiquidToggle checked={p[k]} onChange={(v: boolean) => save({ ...p, [k]: v })} label={title} />
    </div>
  );
  return (
    <section className={cn("space-y-4 p-4 sm:p-5", t.card)} aria-busy={pending}>
      <div className="flex items-center gap-2">
        <EyeOff className="size-5" />
        <h2 className="text-[16px] font-extrabold">Privacy &amp; visibility</h2>
        {pending && <Loader2 className="size-4 animate-spin" />}
      </div>
      <p className={cn("text-[13px]", t.muted)}>
        <PhoneOff className="mr-1 inline size-3.5" /> Phone numbers and emails are never shown between businesses. Everyone talks in the recorded chat.
      </p>
      <div role="radiogroup" aria-label="Who can find my business" className="grid gap-2 sm:grid-cols-3">
        {LEVELS.map((l) => (
          <button key={l.v} type="button" role="radio" aria-checked={p.directory_visibility === l.v} onClick={() => save({ ...p, directory_visibility: l.v })} className={cn("rounded-2xl border p-3 text-left transition", t.line, p.directory_visibility === l.v ? "border-brand ring-2 ring-brand/20" : "")}>
            <p className="text-[14px] font-bold">{l.title}</p>
            <p className={cn("mt-0.5 text-[12px]", t.muted)}>{l.body}</p>
          </button>
        ))}
      </div>
      <div className={cn("divide-y", t.line)}>
        <Row k="public_contact" title="Show my phone and email on my storefront" body="Off by default: visitors see a Message us button instead. When on, shoppers (not other businesses) see your details." />
        <Row k="urgent_calls" title="Allow urgent calls from customers" body="Customers can ask for your number only for something urgent; every request is logged." />
        {showDownline && <Row k="allow_downline_contact" title="Let my sponsor see my phone" body="Only the person who sponsored you, never anyone else." />}
      </div>
    </section>
  );
}
