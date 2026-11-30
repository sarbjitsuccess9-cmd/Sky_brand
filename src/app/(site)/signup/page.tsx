import type { Metadata } from "next";
import { media } from "@/lib/media";
import { AuthShell } from "@/features/auth/components/AuthShell";
import { SignupForm } from "@/features/auth/components/AuthForms";

export const metadata: Metadata = { title: "Create account" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return (
    <AuthShell title="Create your account" subtitle="Shop 100+ categories with tracked delivery and easy returns." image={media.hero.shopping}>
      <SignupForm next={sp.next} />
    </AuthShell>
  );
}
