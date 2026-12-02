import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { homeFor, parseRole } from "@/features/auth/userTypes";
import { AuthScreen } from "@/features/auth/components/AuthForms";
import { listShopTypes } from "@/features/accounts/vendors";

export const metadata: Metadata = { title: "Create account" };

// /signup?as=<type>&next=/path · network invites: /signup?as=network&sponsor=MNET25
export default async function SignupPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const session = await getSession();
  if (session && !sp.next) redirect(homeFor(session.role));
  const shopTypes = (await listShopTypes()).map(({ id, name }) => ({ id, name }));
  return <AuthScreen mode="signup" initialRole={parseRole(sp.as)} next={sp.next} shopTypes={shopTypes} sponsor={sp.sponsor?.slice(0, 50)} />;
}
