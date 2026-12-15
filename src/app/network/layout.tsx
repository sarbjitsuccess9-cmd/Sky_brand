import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/session";
import { getNetworkMember } from "@/features/accounts/network";
import { ensureNode } from "@/features/mlm/engine";
import { MlmShell } from "@/features/mlm/components/MlmShell";
import { NewMemberLoader } from "@/components/ui/BrandLoader";
import { getHeaderInfo } from "@/features/mlm/profile/queries";
import { guardMemberSession } from "@/features/mlm/profile/sessions";
import { PlanExpiryBanner } from "@/features/coupons/components/PlanExpiryBanner"; // PX (renders nothing for network members: no timed plan)

export const metadata: Metadata = { title: { default: "My network", template: "%s · Sky network" }, robots: { index: false } };

// MLM network members (m_vendor_list). PHP equivalent: distributor/. Docs: docs/modules/mlm.md
export default async function NetworkLayout({ children }: { children: React.ReactNode }) {
  const s = await requireRole("network", "/network");
  const m = await getNetworkMember(s.uid);
  if (!m) redirect("/login?as=network");
  if (!(await guardMemberSession(m.id))) redirect("/network/profile/signout"); // this device was signed out from Profile → Security
  const head = await getHeaderInfo(m.id);
  try {
    await ensureNode(m.id, undefined, 0, { deferIfManual: true }); // members who joined through the PHP system get their seat on first visit
  } catch (e) {
    console.error("[mlm] ensureNode", e);
  }
  return (
    <MlmShell name={head.displayName ?? m.name} code={m.user_id} avatar={head.avatar}>
      <NewMemberLoader />
      <PlanExpiryBanner role="network" id={m.id} />
      {children}
    </MlmShell>
  );
}
