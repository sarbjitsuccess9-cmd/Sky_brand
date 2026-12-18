import type { Metadata } from "next";
import { safePath } from "@/lib/safeRedirect";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { homeFor, parseRole } from "@/features/auth/userTypes";
import { getAuthOptions } from "@/features/devstudio/queries";
import { AuthScreen } from "@/features/auth/components/AuthForms";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: true } };

// /login?as=customer|entrepreneur|vendor|retailer|network|franchise (old: business, shop) &next=/path &error=google_*
export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const session = await getSession();
  if (session && !sp.next) redirect(homeFor(session.role));
  const options = await getAuthOptions();
  return (
    <AuthScreen
      options={options}
      mode="login"
      initialRole={parseRole(sp.as)}
      next={sp.next ? safePath(sp.next, "") || undefined : undefined}
      error={sp.error}
      notice={sp.reset === "1" ? "Password updated. Sign in with your new password." : undefined}
      showDemo={process.env.NODE_ENV !== "production"}
      simple={!sp.as && options.simpleByDefault !== false}
    />
  );
}
