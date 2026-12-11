import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import { getStaffAccess } from "@/features/admin/rbac";
import { moduleLabel } from "@/features/admin/modules";
import { PageHeader } from "@/features/admin/components/AdminUI";

export const metadata = { title: "No access" };
const VERB = { view: "see", edit: "change", delete: "delete in", export: "export from" } as const;

export default async function Forbidden({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const a = await getStaffAccess();
  const need = (sp.need && sp.need in VERB ? sp.need : "view") as keyof typeof VERB;
  const label = sp.module ? moduleLabel(sp.module) : "this part of the console";
  return (
    <div className="mx-auto max-w-lg py-10 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-warn/10 text-warn"><LockKeyhole className="size-7" /></span>
      <PageHeader title="That one needs different access" />
      <p className="-mt-3 text-sm text-muted">
        Your role{a ? ` (${a.roleName})` : ""} can&apos;t {VERB[need]} <span className="font-semibold text-ink">{label}</span>. If you need it for your work, ask an Owner or Super admin — they can add it on your staff page.
      </p>
      <div className="mt-6 flex justify-center gap-2">
        <Link href="/admin" className="inline-flex h-10 items-center rounded-full bg-brand px-5 text-[13px] font-semibold text-white hover:bg-brand-600">Back to overview</Link>
        <Link href="/admin/account" className="inline-flex h-10 items-center rounded-full border border-line bg-white px-5 text-[13px] font-semibold hover:border-ink">My access</Link>
      </div>
    </div>
  );
}
