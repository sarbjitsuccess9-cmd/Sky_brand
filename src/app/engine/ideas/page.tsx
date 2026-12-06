import { getEngine } from "@/features/engine/shared/context";
import { listIdeas, listStarterIdeas, STAGES } from "@/features/engine/ideas/queries";
import { IdeaBoard } from "@/features/engine/ideas/IdeaBoard";

export const metadata = { title: "Ideas" };

export default async function IdeasPage() {
  const { me } = await getEngine();
  const [ideas, starters] = await Promise.all([listIdeas(me.id), listStarterIdeas(8)]);
  return <IdeaBoard initial={ideas} stages={STAGES} starters={starters} />;
}
