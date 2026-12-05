"use client";

import { useState } from "react";
import { BadgeCheck, CreditCard, ShieldCheck, SlidersHorizontal, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MemberProfile } from "../queries";
import type { DeviceRow } from "../sessions";
import type { CardData } from "../idcard/render";
import { AboutCard, ContactCard, ImagesCard, PayoutCard } from "./ProfileForms";
import { PrefsCard, PrivacyCard } from "./PrivacyPrefs";
import { SecurityPanel } from "./SecurityPanel";
import { IdCardStudio } from "./IdCardStudio";

const TABS = [
  { id: "profile", label: "Profile", icon: UserRound },
  { id: "card", label: "ID card", icon: CreditCard },
  { id: "privacy", label: "Privacy & alerts", icon: SlidersHorizontal },
  { id: "security", label: "Security", icon: ShieldCheck },
] as const;
type Tab = (typeof TABS)[number]["id"];

export function ProfileHub({ p, devices, card, initialTab }: { p: MemberProfile; devices: DeviceRow[]; card: Omit<CardData, "avatar"> & { avatarUrl: string | null }; initialTab: string }) {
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
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-5">
            <ImagesCard p={p} />
            <AboutCard p={p} />
          </div>
          <div className="space-y-5">
            <ContactCard p={p} />
            <PayoutCard p={p} />
          </div>
        </div>
      )}
      {tab === "card" && <IdCardStudio initial={p.card} data={card} />}
      {tab === "privacy" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <PrivacyCard p={p} />
          <PrefsCard p={p} />
        </div>
      )}
      {tab === "security" && <SecurityPanel p={p} devices={devices} />}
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
