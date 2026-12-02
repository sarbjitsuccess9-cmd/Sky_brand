import type { Metadata } from "next";
import { getEngine, unreadTeamMessages } from "@/features/engine/shared/context";
import { EngineShell } from "@/features/engine/shared/EngineShell";
import { isOnTrial, planDaysLeft } from "@/features/accounts/entrepreneurs";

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
  const unread = await unreadTeamMessages(me.id);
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
    >
      {children}
    </EngineShell>
  );
}
