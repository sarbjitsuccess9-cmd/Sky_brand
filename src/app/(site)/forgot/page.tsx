import type { Metadata } from "next";
import { parseRole } from "@/features/auth/userTypes";
import { AuthScreen } from "@/features/auth/components/AuthForms";

export const metadata: Metadata = { title: "Reset your password" };

export default async function ForgotPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return <AuthScreen mode="forgot" initialRole={parseRole(sp.as)} />;
}
