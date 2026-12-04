import { redirect } from "next/navigation";
import { getEngine } from "@/features/engine/shared/context";
import { isSetupComplete } from "@/features/engine/setup/complete";
import { loadSetupRows } from "@/features/engine/setup/queries";
import { SetupScreen } from "@/features/engine/setup/components/SetupScreen";

export const metadata = { title: "Set up your business" };

export default async function SetupPage() {
  const { me } = await getEngine();
  if (isSetupComplete(me, await loadSetupRows(me.id))) redirect("/engine");
  return <SetupScreen />;
}
