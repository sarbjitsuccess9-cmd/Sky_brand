import Link from "next/link";
import { PageHeader } from "@/features/admin/components/AdminUI";
import { requireRole } from "@/lib/session";
import { saveWebinarAction } from "@/features/webinars/actions";
import { WebinarForm } from "@/features/webinars/components/WebinarForm";

export const metadata = { title: "New webinar" };

export default async function NewWebinarPage() {
  await requireRole("admin", "/admin/webinars/new");
  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="Webinars" title="New webinar or event" actions={<Link href="/admin/webinars" className="text-[13px] font-semibold text-brand">← All webinars</Link>} />
      <WebinarForm action={saveWebinarAction} staff submitLabel="Create webinar" values={{ status: "published", host_type: "staff", host_name: "Sky Brand team", host_photo: "/media/brand/mark.svg" }} />
    </div>
  );
}
