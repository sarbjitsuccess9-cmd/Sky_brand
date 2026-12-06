"use client";

import { useMemo, useState } from "react";
import { BadgeCheck, CreditCard, Download, ShieldCheck, SlidersHorizontal, UserRound } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { cn } from "@/lib/utils";
import type { MemberProfile, MyRequest } from "../queries";
import type { DeviceRow } from "../sessions";
import { cardSvg } from "../idcard/render";
import { ContactCard, DangerZone, ImagesCard, MainProfileForm, PasswordCard, PayoutCard, SignatureCard } from "./ProfileForms";
import { PrefsCard, PrivacyCard } from "./PrivacyPrefs";
import { EmailFlow, PasswordFlow, SecurityPanel } from "./SecurityPanel";
import { IdCardStudio, useCardData, type CardInput } from "./IdCardStudio";

const TABS = [
  { id: "profile", label: "Profile", icon: UserRound },
  { id: "card", label: "ID card", icon: CreditCard },
  { id: "privacy", label: "Language & alerts", icon: SlidersHorizontal },
  { id: "security", label: "Security", icon: ShieldCheck },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** The reference profile card (portrait), always shown in the Profile tab. Its colours / fields come from the saved design. */
function MiniCard({ p, card, onCustomise }: { p: MemberProfile; card: CardInput; onCustomise: () => void }) {
  const c = useCardData(card);
  const svg = useMemo(() => cardSvg("front", { ...p.card, template: "profile" }, c, "mc"), [p.card, c]);
  return (
    <div className="flex items-stretch gap-2">
      <a href="#details" className="hidden select-none items-center text-[11px] font-bold uppercase tracking-[0.2em] text-white/45 hover:text-glow lg:flex [writing-mode:vertical-rl] [transform:rotate(180deg)]">
        Change your ID details here →
      </a>
      <div className="min-w-0 flex-1">
        <div className="mx-auto max-w-[300px] overflow-hidden rounded-[22px] shadow-lift [&>svg]:block [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
        <button onClick={onCustomise} className="mx-auto mt-3 flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[14px] font-bold text-ink hover:bg-glow">
          <Download className="size-4" /> Customise &amp; download
        </button>
      </div>
    </div>
  );
}

export function ProfileHub({ p, devices, card, requests, initialTab }: { p: MemberProfile; devices: DeviceRow[]; card: CardInput; requests: MyRequest[]; initialTab: string }) {
  const [sheet, setSheet] = useState<null | "password" | "email">(null);
  const [tab, setTab] = useState<Tab>((TABS.find((t) => t.id === initialTab)?.id ?? "profile") as Tab);
  const go = (t: Tab) => {
    setTab(t);
    try {
      history.replaceState(null, "", `?tab=${t}`);
    } catch {}
  };
  return (
    <div>
      <div role="tablist" aria-label="Profile sections" className="no-scrollbar sticky top-16 z-30 -mx-4 mb-5 flex gap-2 overflow-x-auto bg-[#060a14]/85 px-4 py-2 backdrop-blur-xl sm:mx-0 sm:rounded-full sm:px-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => go(t.id)}
            className={cn("flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-[13.5px] font-semibold transition", tab === t.id ? "bg-white text-ink" : "bg-white/5 text-white/70 hover:bg-white/10")}
          >
            <t.icon className="size-4" /> {t.label}
          </button>
        ))}
      </div>
      {tab === "profile" && (
        <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
          <div className="space-y-5">
            <MiniCard p={p} card={card} onCustomise={() => go("card")} />
            <PrivacyCard p={p} />
          </div>
          <div className="space-y-5">
            <MainProfileForm p={p} onEmail={() => setSheet("email")} />
            <PasswordCard onOpen={() => setSheet("password")} />
            <SignatureCard p={p} />
            <ContactCard p={p} />
            <PayoutCard p={p} />
            <ImagesCard p={p} />
            <DangerZone requests={requests} />
          </div>
        </div>
      )}
      {tab === "card" && <IdCardStudio initial={p.card} data={card} />}
      {tab === "privacy" && (
        <div className="mx-auto max-w-2xl">
          <PrefsCard p={p} />
        </div>
      )}
      {tab === "security" && <SecurityPanel p={p} devices={devices} />}
      <Sheet open={sheet === "password"} onClose={() => setSheet(null)} title="Change your password">
        <PasswordFlow onDone={() => setSheet(null)} />
      </Sheet>
      <Sheet open={sheet === "email"} onClose={() => setSheet(null)} title={p.email ? "Change your email" : "Add your email"}>
        <EmailFlow onDone={() => setSheet(null)} />
      </Sheet>
    </div>
  );
}

export function KycPill({ verified }: { verified: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider", verified ? "bg-ok/20 text-[#6ee7a0]" : "bg-white/10 text-white/60")}>
      <BadgeCheck className="size-3.5" /> {verified ? "KYC verified" : "KYC pending"}
    </span>
  );
}
