import { getSession } from "@/lib/session";
import { leadsForCsv } from "@/features/funding/queries";
import { ROLE_LABEL, type FundingRole } from "@/features/funding/types";

export const dynamic = "force-dynamic";

// Leads CSV for lender partners. Only masked Aadhaar / PAN are exported. Cells starting with = + - @ are neutralised (spreadsheet formula injection).
const cell = (v: unknown) => {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

export async function GET(req: Request) {
  const s = await getSession();
  if (!s || s.role !== "admin") return new Response("Staff only", { status: 401 });
  const elig = new URL(req.url).searchParams.get("eligibility") ?? undefined;
  const rows = await leadsForCsv(elig && ["eligible", "not_eligible", "untagged"].includes(elig) ? elig : undefined);
  const head = ["Reference", "Applied", "Panel", "Name", "Business", "City", "Phone", "Email", "Purpose", "Amount requested", "Tenure (months)", "Avg monthly turnover", "Eligibility", "Stage", "Lender", "Aadhaar (masked)", "PAN (masked)"];
  const lines = [head.map(cell).join(",")];
  for (const r of rows) {
    lines.push(
      [r.ref, r.created_at, ROLE_LABEL[r.member_role as FundingRole] ?? r.member_role, r.member_name, r.business_name, r.city, r.contact_phone, r.contact_email, r.purpose, r.amount_requested, r.tenure_months, r.avg_turnover, r.eligibility, r.status, r.lender_name, r.aadhaar_masked, r.pan_masked]
        .map(cell)
        .join(","),
    );
  }
  return new Response(`﻿${lines.join("\r\n")}\r\n`, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="sky-loan-leads-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" },
  });
}
