import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/session";
import { adminRegistrations, getWebinarById } from "@/features/webinars/queries";
import { CheckInList } from "@/features/webinars/components/AdminBits";
import { LocalTime } from "@/features/webinars/components/LocalTime";

export const metadata = { title: "Check-in" };
export const dynamic = "force-dynamic";

export default async function CheckInPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("admin", "/admin/webinars");
  const id = Number((await params).id);
  const w = id ? await getWebinarById(id) : null;
  if (!w) notFound();
  const regs = await adminRegistrations(id);
  return (
    <div className="mx-auto max-w-xl">
      <Link href={`/admin/webinars/${id}`} className="text-[13px] font-semibold text-brand">← {w.title}</Link>
      <h1 className="mt-2 font-display text-2xl font-bold tracking-tight">Check-in</h1>
      <p className="mb-4 text-[13px] text-muted"><LocalTime startsAt={w.starts_at} /> · {w.venue ?? "Online"}</p>
      <CheckInList regs={regs} />
    </div>
  );
}
