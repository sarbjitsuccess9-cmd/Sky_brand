import { notFound } from "next/navigation";
import { requirePermission } from "@/features/admin/access";
import { getStaffAccess } from "@/features/admin/rbac";
import { PageHeader } from "@/features/admin/components/AdminUI";
import { allowedMoves } from "@/features/opportunities/core";
import { assignHrAction, eraseCandidateAction, skyInterviewAction, skyInterviewStatusAction, skyMessageAction, skyMoveAction, skyNoteAction } from "@/features/opportunities/admin-actions";
import { CandidatePanel } from "@/features/opportunities/components/CandidatePanel";
import { hrStaff, scopeFor, skyCandidate } from "@/features/opportunities/queries";
import { can } from "@/features/admin/access";

export const metadata = { title: "Candidate" };

export default async function AdminCandidate({ params }: { params: Promise<{ id: string }> }) {
  const s = await requirePermission("hiring", "view");
  const a = await getStaffAccess();
  const d = await skyCandidate(Number((await params).id), await scopeFor(s.uid, !a || a.isOwner || a.isAll), s.uid);
  if (!d) notFound();
  const [canEdit, canDelete, hr] = await Promise.all([can("hiring", "edit"), can("hiring", "delete"), hrStaff()]);
  const moves = canEdit ? allowedMoves(d.app, d.job, "sky_hr") : [];
  return (
    <div>
      <PageHeader title={d.app.name} description={`${d.job.title} · ${d.job.company_name} · ${d.job.hire_mode === "sky" || d.job.owner_kind === "sky" ? "Hire through Sky" : "Direct hire (company screens)"}`} />
      <CandidatePanel viewer="sky" data={d} moves={moves} hr={hr} me={s.uid} backHref="/admin/hiring"
        actions={{ move: skyMoveAction, note: skyNoteAction, message: skyMessageAction, interview: skyInterviewAction, interviewStatus: skyInterviewStatusAction, assign: canEdit ? assignHrAction : undefined, erase: canDelete ? eraseCandidateAction : undefined }} />
    </div>
  );
}
