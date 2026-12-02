import type { Metadata } from "next";
import { requireRole } from "@/lib/session";
import { PartnerShell } from "@/features/partners/components/PartnerShell";

export const metadata: Metadata = { title: { default: "My network", template: "%s · Sky network" }, robots: { index: false } };

// MLM network partners (m_vendor_list). PHP equivalent: distributor/.
export default async function NetworkLayout({ children }: { children: React.ReactNode }) {
  const s = await requireRole("network", "/network");
  return (
    <PartnerShell label="Network" name={s.name}>
      {children}
    </PartnerShell>
  );
}
