import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { media } from "@/lib/media";
import { AuthShell } from "@/features/auth/components/AuthShell";
import { LoginForm } from "@/features/auth/components/AuthForms";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const session = await getSession();
  if (session && !sp.next) redirect(session.role === "entrepreneur" ? "/engine" : session.role === "admin" ? "/admin" : "/account");
  const as = sp.as === "business" ? "business" : "shop";
  return (
    <AuthShell
      title={as === "business" ? "Welcome back, founder." : "Welcome back."}
      subtitle={as === "business" ? "Sign in to your Business Engine and storefront." : "Sign in to track orders, save favourites and check out faster."}
      image={as === "business" ? media.hero.entrepreneur : media.hero.shopping}
    >
      <LoginForm initialAs={as} next={sp.next} error={sp.error} />
      {process.env.NODE_ENV !== "production" && (
        <div className="mt-6 rounded-2xl border border-dashed border-line bg-mist/60 p-4 text-[12px] leading-relaxed text-muted">
          <p className="font-semibold text-ink">Demo accounts (development only)</p>
          <p>Business: meera@halodecor.in · demo1234</p>
          <p>Shopper: rhea.khanna@example.in · demo1234</p>
          <p>Staff: admin@skybrand.in · admin1234 (at /admin/login)</p>
        </div>
      )}
    </AuthShell>
  );
}
