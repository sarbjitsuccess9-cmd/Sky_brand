import "server-only";
import type { PaidPayment, PaymentPurpose, Quote } from "./types";
import * as plan from "./handlers/plan";
import * as expert_session from "./handlers/expert_session";
import * as course from "./handlers/course";
import * as webinar from "./handlers/webinar";
import * as agent_setup from "./handlers/agent_setup";
import * as lead_pack from "./handlers/lead_pack";
import * as automation_service from "./handlers/automation_service";
import * as warehouse from "./handlers/warehouse";
import * as mlm_order from "./handlers/mlm_order";
import * as mlm_plan from "./handlers/mlm_plan";
import * as subscription_cycle from "./handlers/subscription_cycle";
import * as promotion from "./handlers/promotion";
import * as ad_wallet from "./handlers/ad_wallet";
import * as pro_plan from "./handlers/pro_plan";
import * as pro_credits from "./handlers/pro_credits";
import * as test_payment from "./handlers/test_payment";
import * as influencer_campaign from "./handlers/influencer_campaign";
import * as plan_renewal from "./handlers/plan_renewal";

// One handler module per purpose. `default` = fulfil (runs once after payment); optional `quote` = server-side price.
type HandlerModule = {
  default: (refId: string, payment: PaidPayment) => Promise<void>;
  quote?: (refId: string, payer: { role: string; id: number }) => Promise<Quote | null>;
};
const mod = (m: unknown) => {
  const h = m as HandlerModule;
  return { fulfil: h.default, quote: typeof h.quote === "function" ? h.quote : undefined };
};

export const HANDLERS: Record<PaymentPurpose, ReturnType<typeof mod>> = {
  plan: mod(plan),
  expert_session: mod(expert_session),
  course: mod(course),
  webinar: mod(webinar),
  agent_setup: mod(agent_setup),
  lead_pack: mod(lead_pack),
  automation_service: mod(automation_service),
  warehouse: mod(warehouse),
  mlm_order: mod(mlm_order),
  mlm_plan: mod(mlm_plan),
  subscription_cycle: mod(subscription_cycle),
  promotion: mod(promotion),
  ad_wallet: mod(ad_wallet),
  pro_plan: mod(pro_plan),
  pro_credits: mod(pro_credits),
  test_payment: mod(test_payment),
  influencer_campaign: mod(influencer_campaign),
  plan_renewal: mod(plan_renewal),
};
