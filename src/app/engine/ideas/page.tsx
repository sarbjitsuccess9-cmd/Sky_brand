import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { listIdeas, STAGES } from "@/features/engine/ideas/queries";
import { IdeaBoard } from "@/features/engine/ideas/IdeaBoard";

export const metadata = { title: "Ideas" };

export default async function IdeasPage() {
  const { me } = await getEngine();
  const ideas = await listIdeas(me.id);
  return (
    <>
      <PageHeader
        eyebrow="Run · Idea vault"
        title="From spark to shelf"
        description="Park every idea here, score how sure you are, and drag it across as it becomes real. When one is ready, turn it into a product in one click."
      />
      <IdeaBoard initial={ideas} stages={STAGES} />
    </>
  );
}
