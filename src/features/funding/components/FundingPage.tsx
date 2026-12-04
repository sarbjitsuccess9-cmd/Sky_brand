import { getFundingMember } from "../core";
import { getFundingView } from "../queries";
import { FundingPanel } from "./FundingPanel";
import type { Theme } from "./theme";

/** Server wrapper every panel's thin page renders: <FundingPage theme="light" />. */
export async function FundingPage({ theme }: { theme: Theme }) {
  const m = await getFundingMember();
  const view = await getFundingView(m);
  return <FundingPanel view={view} theme={theme} />;
}
