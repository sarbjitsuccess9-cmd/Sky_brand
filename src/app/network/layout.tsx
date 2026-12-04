import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/session";
import { getNetworkMember } from "@/features/accounts/network";
import { ensureNode } from "@/features/mlm/engine";
import { MlmShell } from "@/features/mlm/components/MlmShell";

export const metadata: Metadata = { title: { default: "My network", template: "%s · Sky network" }, robots: { index: false } };

// MLM network members (m_vendor_list). PHP equivalent: distributor/. Docs: docs/modules/mlm.md
export default async function NetworkLayout({ children }: { children: React.ReactNode }) {
  const s = await requireRole("network", "/network");
  const m = await getNetworkMember(s.uid);
  if (!m) redirect("/login?as=network");
  try {
    await ensureNode(m.id, undefined, 0, { deferIfManual: true }); // members who joined through the PHP system get their seat on first visit
  } catch (e) {
    console.error("[mlm] ensureNode", e);
  }
  return (
    <MlmShell name={m.name} code={m.user_id}>
      {children}
    </MlmShell>
  );
}
