import { listJoinProducts } from "@/features/mlm/queries";
import { safePath } from "@/lib/safeRedirect";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { homeFor, parseRole } from "@/features/auth/userTypes";
import { getAuthOptions } from "@/features/devstudio/queries";
import { AuthScreen } from "@/features/auth/components/AuthForms";
import { listShopTypes } from "@/features/accounts/vendors";
import { listProTypeOptions } from "@/features/pros/queries";

export const metadata: Metadata = { title: "Create account", robots: { index: false, follow: true } };

// /signup?as=<type>&next=/path · network invites: /signup?as=network&sponsor=MNET25
export default async function SignupPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const session = await getSession();
  if (session && !sp.next) redirect(homeFor(session.role));
  // Set by "Switch program" so the person doesn't retype their details (30 min, httpOnly).
  let prefill: { name?: string; email?: string } | undefined;
  try {
    const raw = (await cookies()).get("sky_prefill")?.value;
    const v: unknown = raw ? JSON.parse(raw) : null;
    if (v && typeof v === "object") prefill = { name: String((v as { name?: unknown }).name ?? "").slice(0, 120), email: String((v as { email?: unknown }).email ?? "").slice(0, 190) };
  } catch {}
  const shopTypes = (await listShopTypes()).map(({ id, name }) => ({ id, name }));
  const proTypes = await listProTypeOptions();
  const role = parseRole(sp.as);
  const options = await getAuthOptions();
  const joinProducts = await listJoinProducts(); // the role switcher can reach "network" from any tab
  return <AuthScreen options={options} simple={!sp.as && !sp.sponsor && !sp.product && options.simpleByDefault !== false} mode="signup" initialRole={role} next={sp.next ? safePath(sp.next, "") || undefined : undefined} shopTypes={shopTypes} proTypes={proTypes} sponsor={sp.sponsor?.slice(0, 50)} joinProducts={joinProducts} product={sp.product?.slice(0, 12)} prefill={prefill} />;
}
