import { notFound } from "next/navigation";
import { getEngine } from "@/features/engine/shared/context";
import { allowedMoves } from "@/features/opportunities/core";
import { companyInterviewAction, companyInterviewStatusAction, companyMessageAction, companyNoteAction, moveCandidateAction } from "@/features/opportunities/engine-actions";
import { CandidatePanel } from "@/features/opportunities/components/CandidatePanel";
import { companyCandidate } from "@/features/opportunities/queries";

export const metadata = { title: "Candidate" };

export default async function CandidatePage({ params }: { params: Promise<{ id: string; appId: string }> }) {
  const { me } = await getEngine();
  const p = await params;
  const d = await companyCandidate(me.id, Number(p.id), Number(p.appId));
  if (!d) notFound(); // someone else's candidate, or one Sky HR has not handed over yet: indistinguishable on purpose
  return (
    <CandidatePanel viewer="company" data={d} moves={allowedMoves(d.app, d.job, "company")} backHref={`/engine/hiring/${d.job.id}`}
      actions={{ move: moveCandidateAction, note: companyNoteAction, message: companyMessageAction, interview: companyInterviewAction, interviewStatus: companyInterviewStatusAction }} />
  );
}
