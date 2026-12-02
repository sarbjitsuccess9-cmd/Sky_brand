import type { Metadata } from "next";
import Link from "next/link";
import { media } from "@/lib/media";
import { findResetToken } from "@/features/auth/reset";
import { inSentence, userType } from "@/features/auth/userTypes";
import { AuthShell } from "@/features/auth/components/AuthShell";
import { ResetForm } from "@/features/auth/components/AuthForms";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

// Opened from the email link: /reset?token=...
export default async function ResetPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const token = (await searchParams).token ?? "";
  const row = await findResetToken(token);
  if (!row) {
    return (
      <AuthShell title="This link has expired" subtitle="Reset links work once, for one hour. Ask for a fresh one — it takes ten seconds." image={media.hero.city}>
        <Link href="/forgot" className="inline-flex h-12 items-center rounded-full bg-ink px-6 text-sm font-semibold text-white">
          Send me a new link
        </Link>
      </AuthShell>
    );
  }
  return (
    <AuthShell title="Choose a new password" subtitle={`For your ${inSentence(userType(row.role).label)} account. You'll be signed in right after.`} image={userType(row.role).scene}>
      <ResetForm token={token} />
    </AuthShell>
  );
}
