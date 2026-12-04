import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { formatDate } from "@/lib/format";
import { getAccount } from "@/features/accounts/registry";
import { membershipsFor } from "@/features/programs/queries";
import { ProgramsView, type LeftProgram } from "@/features/programs/components/ProgramsView";
import { isProgramRole } from "@/features/programs/programs";

export const metadata: Metadata = { title: "My program" };

// /programs — one program at a time. Switching keeps the old program's data for 15 days (src/features/programs).
export default async function ProgramsPage() {
  const session = await getSession();
  if (!session) redirect("/login?next=/programs");
  if (!isProgramRole(session.role)) redirect("/admin");
  const acc = await getAccount(session.role, session.uid);
  const history = await membershipsFor(acc?.email ?? session.email);
  const left: LeftProgram[] = history
    .filter((m) => m.status === "left" && m.purge_after && new Date(m.purge_after).getTime() > Date.now())
    .map((m) => ({ role: m.role, until: formatDate(m.purge_after) }));
  return (
    <div className="wrap py-8 lg:py-12">
      <p className="eyebrow text-brand">Programs</p>
      <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
        One program at a time, <span className="font-serif font-normal italic text-gradient">your choice.</span>
      </h1>
      <div className="mt-6">
        <ProgramsView current={session.role} left={left} />
      </div>
    </div>
  );
}
