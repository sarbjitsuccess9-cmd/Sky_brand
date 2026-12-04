import type { Metadata } from "next";
import { requireRole } from "@/lib/session";
import { PartnerShell } from "@/features/partners/components/PartnerShell";

export const metadata: Metadata = { title: { default: "Franchise desk", template: "%s · Franchise desk" }, robots: { index: false } };

// Franchise owners (f_distributor_list). PHP equivalent: franchise/.
export default async function FranchiseLayout({ children }: { children: React.ReactNode }) {
  const s = await requireRole("franchise", "/franchise");
  return (
    <PartnerShell label="Franchise" name={s.name} fundingHref="/franchise/funding">
      {children}
    </PartnerShell>
  );
}
