import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/session";
import { getCustomer } from "@/features/accounts/customers";
import { ProfileForms } from "@/features/shop/components/ProfileForms";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const session = await requireRole("customer", "/account/profile");
  const c = await getCustomer(session.uid);
  if (!c) notFound();
  return (
    <div>
      <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl">Your profile</h1>
      <p className="mt-1 text-[15px] text-muted">Customer ID <span className="font-mono">{c.code}</span></p>
      <div className="mt-6">
        <ProfileForms
          p={{ firstname: c.firstname, lastname: c.lastname, email: c.email, contact: c.contact, gender: (c as unknown as { gender?: string }).gender ?? "", address: c.address, google: Boolean(c.google_id) }}
        />
      </div>
    </div>
  );
}
