import { FundingPage } from "@/features/funding/components/FundingPage";

export const metadata = { title: "Funding & loans" };
export const dynamic = "force-dynamic";

export default function Page() {
  return <FundingPage theme="seller" />;
}
