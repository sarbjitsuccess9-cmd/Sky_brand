import { csvResponse } from "@/features/leadgen/export";
import { sessionMember } from "@/features/leadgen/member";

export const dynamic = "force-dynamic";
export async function GET() {
  return csvResponse(await sessionMember(), "seller");
}
