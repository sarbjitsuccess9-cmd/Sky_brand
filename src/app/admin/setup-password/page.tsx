import type { Metadata } from "next";
import Link from "next/link";
import { KeyRound } from "lucide-react";
import { Wordmark } from "@/components/layout/Logo";
import { SetupPasswordForm } from "@/features/admin/components/SetupPasswordForm";
import { peekStaffToken } from "@/features/admin/staff/invite";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Set your password", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

// Public, one-time page. The token in the URL is the proof; it is never echoed back, and Referrer-Policy is "no-referrer" for this page.
export default async function SetupPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const token = String((await searchParams).token ?? "").slice(0, 120);
  const info = token ? await peekStaffToken(token) : null;
  const first = info?.name.split(/\s+/)[0];
  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-night px-4 py-10">
      <div className="grid-lines absolute inset-0 opacity-50" />
      <div className="absolute -left-40 top-10 size-[520px] rounded-full bg-brand/25 blur-[140px]" />
      <div className="relative w-full max-w-[440px]">
        <div className="mb-6 flex flex-col items-center"><Wordmark dark /><p className="mt-1 font-mono text-[10px] uppercase tracking-[0.2em] text-glow">Staff console</p></div>
        <div className="rounded-3xl border border-white/10 bg-white p-7 shadow-lift sm:p-8">
          <div className="mb-6 flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand"><KeyRound className="size-5" /></span>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">{info ? `Welcome${first ? `, ${first}` : ""}` : "This link isn't valid"}</h1>
              <p className="text-sm text-muted">
                {info
                  ? "Choose a strong password for your staff account. This link works once."
                  : "It has expired or was already used. Ask an Owner for a new one, or run the set-password script on the server."}
              </p>
            </div>
          </div>
          {info ? (
            <SetupPasswordForm token={token} email={info.email} />
          ) : (
            <Link href={env.adminLoginPath} className="text-sm font-semibold text-brand">Go to staff sign in →</Link>
          )}
        </div>
      </div>
    </div>
  );
}
