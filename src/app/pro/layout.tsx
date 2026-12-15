import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/session";
import { PartnerShell } from "@/features/partners/components/PartnerShell";
import { ProNav } from "@/features/pros/components/ProNav";
import { Card } from "@/features/pros/components/ui";
import { countOffers } from "@/features/pros/enquiryAdapter";
import { expireSubscriptions } from "@/features/pros/lifecycle";
import { getPro } from "@/features/pros/queries";
import { unreadBizCount } from "@/features/messaging/service";

export const metadata: Metadata = { title: { default: "Partner desk", template: "%s · Partner desk" }, robots: { index: false } };

// Professional partners (sky_pros): CA, lawyer, documenter, accountant… They are businesses on Sky, not staff — nothing under /pro touches /admin.
export default async function ProLayout({ children }: { children: React.ReactNode }) {
  const s = await requireRole("pro", "/pro");
  const pro = await getPro(s.uid);
  if (!pro) redirect("/login?as=pro");
  if (pro.status === "rejected" || pro.status === "suspended") {
    return (
      <PartnerShell label="Partner" name={s.name}>
        <Card title={pro.status === "rejected" ? "We couldn't approve this application" : "Your partner account is paused"}>
          <p className="text-[14.5px] text-muted">{pro.status_reason || "Please talk to our support team and we'll sort it out."}</p>
          <a href="/support" className="mt-4 inline-flex h-10 items-center rounded-full bg-brand px-5 text-[13.5px] font-semibold text-white">Talk to support</a>
        </Card>
      </PartnerShell>
    );
  }
  void expireSubscriptions().catch(() => 0);
  const [offers, unread] = await Promise.all([pro.status === "verified" ? countOffers(pro.id) : 0, unreadBizCount({ role: "pro", id: pro.id }).catch(() => 0)]);
  return (
    <PartnerShell label="Partner" name={s.name}>
      <ProNav counts={{ "/pro/leads": offers, "/pro/messages": unread }} />
      {pro.status === "pending" && (
        <div className="mb-5 rounded-2xl border border-gold/40 bg-gold/10 px-4 py-3 text-[14px]">
          <p className="font-semibold">Your profile is waiting for review.</p>
          <p className="text-muted">Add your registration number and upload a licence or ID paper in <a className="font-semibold text-brand" href="/pro/profile">Profile</a>. We usually verify within 48 hours — then enquiries start coming.</p>
        </div>
      )}
      {children}
    </PartnerShell>
  );
}
