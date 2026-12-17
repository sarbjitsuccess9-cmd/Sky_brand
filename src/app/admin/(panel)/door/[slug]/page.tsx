import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getStaffAccess } from "@/features/admin/rbac";
import { getLoginTypeBySlug } from "@/features/admin/roles/service";

export const metadata = { title: "Signing you in" };

// Where a custom login type sends people after the normal staff sign-in. Right role → landing page. Wrong role → a plain explanation
// (they are still signed in as themselves, with their own role's access; the door grants nothing extra).
export default async function Door({ params }: { params: Promise<{ slug: string }> }) {
  const lt = await getLoginTypeBySlug((await params).slug);
  if (!lt || !lt.is_active) notFound();
  const a = await getStaffAccess();
  if (!a) notFound();
  if (a.isOwner || (a.roleId && lt.role_ids.includes(a.roleId))) redirect(lt.landing_route);
  return (
    <div className="mx-auto max-w-lg py-16 text-center">
      <h1 className="font-display text-2xl font-bold">This door is for {lt.role_names.join(", ") || "other roles"}</h1>
      <p className="mt-2 text-muted">You are signed in as {a.name} ({a.roleName}). Your own sign-in page is the main staff console.</p>
      <Link href="/admin" className="mt-5 inline-flex h-11 items-center rounded-full bg-brand px-5 text-sm font-semibold text-white">Go to my console</Link>
    </div>
  );
}
