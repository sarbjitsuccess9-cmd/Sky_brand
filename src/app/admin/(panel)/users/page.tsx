import Link from "next/link";
import { Search } from "lucide-react";
import { PageHeader } from "@/features/admin/components/AdminUI";
import { can, requirePermission } from "@/features/admin/access";
import { searchUsers } from "@/features/users360/queries";
import { ROLE_DEFS, USER_ROLES, type UserRole } from "@/features/users360/roles";
import { CandidateList, SearchBox } from "@/features/users360/components/Parts";
import { cn } from "@/lib/utils";

export const metadata = { title: "Users" };

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string; role?: string }> }) {
  await requirePermission("users360", "view");
  const { q = "", role = "" } = await searchParams;
  // Only offer the account types this staff member may view.
  const viewable: UserRole[] = [];
  for (const r of USER_ROLES) if (await can(ROLE_DEFS[r].module, "view")) viewable.push(r);
  const roles = (USER_ROLES as string[]).includes(role) && viewable.includes(role as UserRole) ? [role as UserRole] : viewable;
  const results = q.trim() ? await searchUsers(q, { roles }) : [];
  const counts = new Map<string, number>();
  for (const r of results) counts.set(r.role, (counts.get(r.role) ?? 0) + 1);
  const qs = (r?: string) => `/admin/users?q=${encodeURIComponent(q)}${r ? `&role=${r}` : ""}`;

  return (
    <div>
      <PageHeader eyebrow="People" title="Find anyone" description="One box for every kind of account — shoppers, entrepreneurs, B2B and retail sellers, network members, franchise owners and staff." actions={<Link href="/admin/support/desk" className="inline-flex h-9 items-center rounded-full bg-ink px-4 text-[13px] font-semibold text-white hover:bg-night-3">Open the support desk</Link>} />
      <div className="mb-4 max-w-3xl"><SearchBox q={q} autoFocus /></div>
      {!q.trim() ? (
        <div className="max-w-3xl rounded-2xl border border-dashed border-line bg-white p-6 text-[13.5px] text-muted">
          <p className="mb-2 font-semibold text-ink">What you can type</p>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {["A user ID — 201 or #201", "A registered e-mail — meera@halodecor.in", "A mobile number — 98100 10001", "A name or business — Halo Decor", "An order code — SKY-2601 (finds the buyer and the sellers)", "A member or referral code — MNET9002, CL1001"].map((t) => <li key={t} className="flex gap-2"><Search className="mt-0.5 size-3.5 shrink-0 text-faint" /> {t}</li>)}
          </ul>
        </div>
      ) : (
        <>
          <div className="no-scrollbar mb-3 flex gap-1.5 overflow-x-auto">
            <Link href={qs()} className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold", roles.length > 1 ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line")}>All types</Link>
            {viewable.map((r) => (
              <Link key={r} href={qs(r)} className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold", roles.length === 1 && roles[0] === r ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink")}>{ROLE_DEFS[r].badge}{counts.get(r) ? ` · ${counts.get(r)}` : ""}</Link>
            ))}
          </div>
          {results.length === 0 ? (
            <p className="rounded-2xl border border-line bg-white p-6 text-[13.5px] text-muted">Nobody matches “{q}”. Try fewer letters, or the mobile number without the +91.</p>
          ) : (
            <>
              <p className="mb-2 text-[12.5px] text-muted">{results.length} {results.length === 1 ? "person" : "people"} found. E-mail and mobile are masked here — open the profile to reveal (recorded).</p>
              <CandidateList items={results} />
            </>
          )}
        </>
      )}
    </div>
  );
}
