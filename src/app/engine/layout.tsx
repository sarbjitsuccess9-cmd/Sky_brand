import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getEngine, unreadTeamMessages } from "@/features/engine/shared/context";
import { EngineShell } from "@/features/engine/shared/EngineShell";
import { wantsNetworking } from "@/features/engine/network/access";
import { isSetupComplete } from "@/features/engine/setup/complete";
import { loadSetupRows } from "@/features/engine/setup/queries";
import { SetupScreen } from "@/features/engine/setup/components/SetupScreen";
import { WelcomeToast } from "@/features/engine/setup/components/WelcomeToast";
import { getModels } from "@/features/models/server";
import { isOnTrial, planDaysLeft } from "@/features/accounts/entrepreneurs";
import { PlanExpiryBanner } from "@/features/coupons/components/PlanExpiryBanner"; // PX

export const metadata: Metadata = { title: { default: "Business Engine", template: "%s · Business Engine" }, robots: { index: false } };

const PLAN: Record<string, string> = {
  spark: "Spark",
  ignite: "Ignite",
  ascend: "Ascend",
  summit: "Summit",
  titan: "Titan",
  empire: "Empire",
  starter: "Starter",
  growth: "Growth",
  accelerator: "Accelerator",
  enterprise: "Enterprise",
};

// Entrepreneur back office. getEngine() redirects to /login?as=business when not signed in.
export default async function EngineLayout({ children }: { children: React.ReactNode }) {
  const { me, site } = await getEngine();
  // Mandatory setup gate: until the business is set up, only /engine/setup opens (see src/proxy.ts for the path header).
  const path = (await headers()).get("x-sky-path") ?? "";
  if (!isSetupComplete(me, await loadSetupRows(me.id))) {
    if (path && !path.startsWith("/engine/setup")) redirect("/engine/setup");
    return <div className="min-h-dvh bg-white">{path ? children : <SetupScreen />}</div>;
  }
  const justFinished = (await cookies()).has("sky_welcome");
  const unread = await unreadTeamMessages(me.id);
  const [networking, bm] = await Promise.all([wantsNetworking(me.id), getModels(me.id)]);
  return (
    <EngineShell
      name={me.name}
      email={me.email}
      businessName={me.business_name || "Your business"}
      logo={me.profile_image}
      storeUrl={site ? `/store/${site.subdomain}` : null}
      planLabel={PLAN[me.subscription_plan] ?? me.subscription_plan}
      daysLeft={planDaysLeft(me)}
      trial={isOnTrial(me)}
      unread={unread}
      networking={networking}
      models={bm.models}
      primaryModel={bm.primary}
    >
      {justFinished && <WelcomeToast name={me.name.split(" ")[0] || "friend"} />}
      {!path.startsWith("/engine/billing/renew") && <PlanExpiryBanner role="entrepreneur" id={me.id} />}
      {children}
    </EngineShell>
  );
}
