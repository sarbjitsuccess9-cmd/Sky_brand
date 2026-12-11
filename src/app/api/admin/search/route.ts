import { NextResponse, type NextRequest } from "next/server";
import { getStaffAccess } from "@/features/admin/rbac";
import { searchEverything } from "@/features/admin/search";

// Command-palette search. Staff only; each user type is searched only if the staff member may view that module.
export async function GET(req: NextRequest) {
  const a = await getStaffAccess();
  if (!a || a.status !== "active") return NextResponse.json({ results: [] }, { status: 401 });
  const q = req.nextUrl.searchParams.get("q") ?? "";
  const results = await searchEverything(q, a);
  return NextResponse.json({ results }, { headers: { "Cache-Control": "no-store" } });
}
