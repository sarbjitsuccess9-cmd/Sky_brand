"use client";

import { MessageBusinessButton } from "@/features/messaging/components/MessageBusinessButton";
import { UrgentCallButton } from "@/features/privacy/components/UrgentCallButton";

/** "Message us" (always) + "Urgent? Call" (when the store keeps its phone private). Phone numbers are never printed on private storefronts. */
export function StoreChat({ ownerId, name, showUrgent, className }: { ownerId: number; name: string; showUrgent: boolean; className?: string }) {
  return (
    <div className={className ?? "mt-6 flex flex-wrap gap-3"}>
      <MessageBusinessButton targetRole="entrepreneur" targetId={ownerId} context={{ type: "seller", label: `Ask ${name}` }} label="Message us" className="!rounded-[var(--s-radius,9999px)] !bg-[var(--s-accent)] !text-[var(--s-on-accent)]" />
      {showUrgent && <UrgentCallButton targetRole="entrepreneur" targetId={ownerId} businessName={name} context="storefront" />}
    </div>
  );
}
