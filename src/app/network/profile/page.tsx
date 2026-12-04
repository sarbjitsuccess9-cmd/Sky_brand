import { redirect } from "next/navigation";
import { requireRole } from "@/lib/session";
import { formatDate } from "@/lib/format";
import { getNetworkMember } from "@/features/accounts/network";
import { Checklist } from "@/features/partners/components/PartnerShell";
import { ProfileForm } from "@/features/partners/components/ProfileForm";
import { PageTitle } from "@/features/mlm/components/ui";

export const metadata = { title: "Profile & KYC" };

export default async function NetworkProfile() {
  const s = await requireRole("network", "/network/profile");
  const m = await getNetworkMember(s.uid);
  if (!m) redirect("/login?as=network");
  return (
    <>
      <PageTitle eyebrow={`Member ${m.user_id}`} title="Your details &" accent="payouts." />
      <div className="grid gap-5 text-ink lg:grid-cols-2">
        <div className="rounded-3xl bg-white p-5 sm:p-6">
          <h2 className="font-display text-xl font-bold">KYC & payouts</h2>
          <p className="mt-1 text-[13px] text-muted">Payouts need all four. Upload documents with the network support team.</p>
          <div className="mt-4">
            <Checklist
              items={[
                { label: "PAN card", done: Boolean(m.pan_number) },
                { label: "Aadhaar", done: Boolean(m.aadhaar_number) },
                { label: "Bank account or UPI", done: Boolean(m.bank_account_number || m.upi_id) },
                { label: "KYC verified by Sky", done: Boolean(m.is_kyc_verified), hint: m.is_kyc_verified ? undefined : "Usually within 2 working days of upload" },
              ]}
            />
          </div>
        </div>
        <div className="rounded-3xl bg-white p-5 sm:p-6">
          <h2 className="font-display text-xl font-bold">Your details</h2>
          <p className="mb-4 mt-1 text-[13px] text-muted">
            Sponsor: {m.sponsor_id || "—"} · Joined {formatDate(m.registration_date)}
          </p>
          <ProfileForm
            kind="network"
            fields={[
              { name: "mobile", label: "Mobile", value: m.mobile, type: "tel" },
              { name: "upi_id", label: "UPI for payouts", value: m.upi_id, placeholder: "name@bank" },
              { name: "city", label: "City", value: m.city },
              { name: "state", label: "State", value: m.state },
              { name: "pincode", label: "Pincode", value: m.pincode },
            ]}
          />
        </div>
      </div>
    </>
  );
}
