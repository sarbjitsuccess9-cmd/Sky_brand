// Rows of the plan comparison table. Keys match sky_plan_details.matrix (JSON) — add a row here + a key in the seed.
export const PLAN_ROWS: { key: string; label: string }[] = [
  { key: "support", label: "Customer support" },
  { key: "guidance", label: "Online guidance" },
  { key: "website", label: "Brand website generation" },
  { key: "marketplace", label: "Sell on the Sky Brand marketplace" },
  { key: "sync", label: "Marketplace sync" },
  { key: "app", label: "App generation" },
  { key: "documents", label: "Documents filed for you" },
  { key: "meetings", label: "Meetings with a business specialist" },
  { key: "manager", label: "Special manager" },
  { key: "adCredits", label: "Advertising credits on us" },
  { key: "leads", label: "Guaranteed leads in under 1 week" },
  { key: "customerCare", label: "Customer care for your own business" },
  { key: "leadgen", label: "Lead generator" },
  { key: "pipeline", label: "Supply-chain pipeline builder" },
  { key: "mlmBuilder", label: "NICI engine (network builder)" },
  { key: "ownGateway", label: "Your own payment gateway (money straight to you)" },
];

export type PlanMatrix = Record<string, string | boolean>;
