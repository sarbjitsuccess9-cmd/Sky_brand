import { NextResponse } from "next/server";
import { audit } from "@/features/admin/audit";
import { can } from "@/features/admin/access";
import { getStaffAccess } from "@/features/admin/rbac";
import { getApp, getJob, sha256 } from "@/features/opportunities/core";
import { readResume } from "@/features/opportunities/files";
import { scopeFor, skyCandidate } from "@/features/opportunities/queries";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

// GET /api/hiring/resume/[id]  (?t=<guest token>)  — a CV is served only to: the candidate (account, or private token), the company that owns
// the posting once the candidate was handed over, or Sky HR staff who may open that candidate. Everything else gets a plain 404.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const notFound = () => new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const app = Number.isFinite(id) && id > 0 ? await getApp(id) : null;
  if (!app?.resume_path) return notFound();
  const job = await getJob(app.job_id);
  if (!job) return notFound();
  const s = await getSession();
  let allowed = false;
  let staffView = false;
  if (s?.role === "admin") {
    if (await can("hiring", "view")) {
      const a = await getStaffAccess();
      allowed = !!(await skyCandidate(app.id, await scopeFor(s.uid, !a || a.isOwner || a.isAll), s.uid));
      staffView = allowed;
    }
  } else if (s?.role === "entrepreneur") {
    allowed = job.owner_kind === "entrepreneur" && job.owner_id === s.uid && app.visible_to_company === 1;
  } else if (s) {
    allowed = app.applicant_role === s.role && app.applicant_id === s.uid;
  }
  if (!allowed) {
    const t = new URL(req.url).searchParams.get("t");
    allowed = !!t && app.applicant_role === null && !!app.token_hash && app.token_hash === sha256(t);
  }
  if (!allowed) return notFound();
  const buf = await readResume(app.resume_path);
  if (!buf) return notFound();
  if (staffView) await audit({ action: "hiring.resume.view", module: "hiring", targetType: "application", targetId: app.id, detail: "Opened a CV" });
  const name = (app.resume_name ?? "cv").replace(/[^\w.\- ]/g, "_");
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": app.resume_mime ?? "application/octet-stream",
      "Content-Disposition": `attachment; filename="${name}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
