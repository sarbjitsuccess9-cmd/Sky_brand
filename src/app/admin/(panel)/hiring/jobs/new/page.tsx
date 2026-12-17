import { requirePermission } from "@/features/admin/access";
import { PageHeader } from "@/features/admin/components/AdminUI";
import { adminSaveJobAction } from "@/features/opportunities/admin-actions";
import { JobForm } from "@/features/opportunities/components/JobForm";

export const metadata = { title: "New Sky posting" };

export default async function NewSkyJob() {
  await requirePermission("hiring", "edit");
  return (
    <div>
      <PageHeader title="New Sky posting" description="A role at Sky Brand itself. Applicants are always screened by Sky HR." />
      <div className="max-w-3xl"><JobForm action={adminSaveJobAction} variant="admin" canSky publishLabel="Publish" /></div>
    </div>
  );
}
