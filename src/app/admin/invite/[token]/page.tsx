import type { Metadata } from "next";
import Link from "next/link";
import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { env } from "@/lib/env";
import { peekStaffToken } from "@/features/admin/staff/invite";
import { one } from "@/lib/db";
import { Wordmark } from "@/components/layout/Logo";
import { InviteForm } from "@/features/admin/components/InviteForm";

export const metadata: Metadata = { title: "Staff invite", robots: { index: false } };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const p = await one<{ name: string; email: string; role_name: string | null }>(
    `SELECT TRIM(CONCAT(u.firstname,' ',u.lastname)) AS name, u.email, r.name AS role_name
     FROM sky_staff_profiles p JOIN users u ON u.id = p.user_id LEFT JOIN sky_admin_roles r ON r.id = p.role_id
     WHERE p.invite_hash = ? AND p.invite_expires_at > NOW() AND p.status = 'invited'`,
    [createHash("sha256").update(token).digest("hex")],
  ).catch(() => null);
  // Links made by the newer one-time-link system arrive here too when an old e-mail template is used.
  if (!p && (await peekStaffToken(token))) redirect(`/admin/setup-password?token=${encodeURIComponent(token)}`);
  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-night px-4 py-10">
      <div className="grid-lines absolute inset-0 opacity-50" />
      <div className="absolute -left-40 top-10 size-[520px] rounded-full bg-brand/25 blur-[140px]" />
      <div className="relative w-full max-w-[420px]">
        <div className="mb-6 flex flex-col items-center"><Wordmark dark /><p className="mt-1 font-mono text-[10px] uppercase tracking-[0.2em] text-glow">Staff console</p></div>
        <div className="rounded-3xl border border-white/10 bg-white p-7 shadow-lift sm:p-8">
          <div className="mb-6 flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand"><ShieldCheck className="size-5" /></span>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">{p ? `Welcome, ${p.name.split(" ")[0]}` : "Link not valid"}</h1>
              <p className="text-sm text-muted">{p ? `You've been added as ${p.role_name ?? "staff"}. Choose a password to get started.` : "This invite has expired or was already used."}</p>
            </div>
          </div>
          {p ? <InviteForm token={token} /> : <Link href={env.adminLoginPath} className="text-sm font-semibold text-brand">Go to staff sign in →</Link>}
        </div>
      </div>
    </div>
  );
}
