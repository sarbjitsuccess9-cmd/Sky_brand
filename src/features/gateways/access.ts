import "server-only";
import { one } from "@/lib/db";
import { planAtLeast } from "@/features/home/planRank";

/** Connecting a business's OWN payment gateway (money goes straight to them) is a Summit-and-above feature. */
export const OWN_GATEWAY_MIN_PLAN = "summit" as const;

export async function ownGatewayAllowed(ebVendorId: number): Promise<boolean> {
  const r = await one<{ plan: string | null }>("SELECT COALESCE(sky_plan, subscription_plan) AS plan FROM eb_vendor_list WHERE id = ?", [ebVendorId]);
  return planAtLeast(r?.plan, OWN_GATEWAY_MIN_PLAN);
}
