"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one, query, transaction } from "@/lib/db";
import { decryptSensitive } from "@/features/funding/crypto";
import { logEvent, promoteEarning } from "./core";
import { fail, ok, type ActionResult } from "./types";
import { notifyInfluencerDecision } from "@/features/notifications/events";
import { requirePermission } from "@/features/admin/access";

// Staff actions for /admin/influencers. Every one starts with requirePermission("influencers", "edit").
const str = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string).trim() : "");
const refresh = () => ["/admin/influencers", "/influencers", "/creator", "/engine/influencers", "/seller/influencers"].forEach((p) => revalidatePath(p, "layout"));

export async function decideApplicationAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const staff = await requirePermission("influencers", "edit");
  const id = Number(str(fd, "id"));
  const decision = str(fd, "decision");
  const note = str(fd, "note").slice(0, 500);
  if (!["approve", "reject"].includes(decision)) return fail("Choose approve or reject.");
  if (decision === "reject" && note.length < 5) return fail("Tell the applicant why — they'll see this note.");
  const r = await exec("UPDATE sky_influencers SET status = ?, admin_note = ?, decided_by = ?, decided_at = NOW() WHERE id = ? AND status IN ('pending','rejected')", [decision === "approve" ? "approved" : "rejected", note || null, staff.uid, id]);
  if (!r.affectedRows) return fail("That application has already been decided.");
  await notifyInfluencerDecision(id, decision === "approve", note);
  refresh();
  return ok(decision === "approve" ? "Approved — they're in the directory" : "Application rejected");
}

export async function setCreatorFlagsAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("influencers", "edit");
  const id = Number(str(fd, "id"));
  const field = str(fd, "field");
  const row = await one<{ status: string }>("SELECT status FROM sky_influencers WHERE id = ?", [id]);
  if (!row) return fail("Creator not found.");
  if (field === "verified") await exec("UPDATE sky_influencers SET is_verified = ? WHERE id = ?", [str(fd, "value") === "1" ? 1 : 0, id]);
  else if (field === "promoted") await exec("UPDATE sky_influencers SET is_promoted = ?, promo_weight = IF(? = 1, GREATEST(promo_weight, 10), promo_weight) WHERE id = ?", [str(fd, "value") === "1" ? 1 : 0, str(fd, "value") === "1" ? 1 : 0, id]);
  else if (field === "weight") {
    const w = Math.round(Number(str(fd, "value")));
    if (!Number.isFinite(w) || w < 0 || w > 1000) return fail("Weight is 0–1000.");
    await exec("UPDATE sky_influencers SET promo_weight = ? WHERE id = ?", [w, id]);
  } else if (field === "status") {
    const to = str(fd, "value");
    if (!["suspended", "approved"].includes(to) || !["approved", "suspended"].includes(row.status)) return fail("Only approved creators can be suspended or reinstated.");
    await exec("UPDATE sky_influencers SET status = ?, admin_note = ? WHERE id = ?", [to, str(fd, "note").slice(0, 500) || null, id]);
  } else return fail("Unknown change.");
  refresh();
  return ok("Saved");
}

/** Release every approved ledger row of one creator as paid. Blocked while one of their engagements has an open dispute. */
export async function releasePayoutAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const staff = await requirePermission("influencers", "edit");
  const id = Number(str(fd, "id"));
  const ref = str(fd, "ref").slice(0, 80);
  if (ref.length < 4) return fail("Enter the UTR / UPI reference of the transfer you made.");
  const held = await one("SELECT d.id FROM sky_influencer_disputes d JOIN sky_influencer_engagements e ON e.id = d.engagement_id WHERE e.influencer_id = ? AND d.status = 'open' LIMIT 1", [id]);
  if (held) return fail("This creator has an open dispute — resolve it first.");
  const amount = await transaction(async (conn) => {
    const rows = await query<{ id: number; engagement_id: number | null; net_amount: number }>("SELECT id, engagement_id, net_amount FROM sky_influencer_ledger WHERE influencer_id = ? AND status = 'approved' FOR UPDATE", [id], conn);
    if (!rows.length) return 0;
    await exec("UPDATE sky_influencer_ledger SET status = 'paid', payout_ref = ?, paid_by = ?, paid_at = NOW() WHERE influencer_id = ? AND status = 'approved'", [ref, staff.uid, id], conn);
    for (const eid of new Set(rows.map((r) => r.engagement_id).filter(Boolean) as number[])) {
      await exec("UPDATE sky_influencer_engagements SET status = 'completed', completed_at = NOW() WHERE id = ? AND status = 'approved'", [eid], conn);
      await exec("INSERT INTO sky_influencer_events (engagement_id, actor, kind, note) VALUES (?, 'staff', 'paid', ?)", [eid, `Payout released · ref ${ref}`], conn);
    }
    return rows.reduce((n, r) => n + Number(r.net_amount), 0);
  });
  if (!amount) return fail("Nothing is waiting to be paid.");
  refresh();
  return ok(`Marked ₹${amount.toLocaleString("en-IN")} as paid`);
}

/** Staff need the real UPI / bank details to send money. Decrypted server-side for admins only, never stored in logs. */
export async function revealPayoutAction(id: number): Promise<{ ok: boolean; text?: string; error?: string }> {
  await requirePermission("influencers", "edit");
  const r = await one<{ payout_enc: string | null; payout_method: string | null }>("SELECT payout_enc, payout_method FROM sky_influencers WHERE id = ?", [Number(id)]);
  if (!r?.payout_enc) return { ok: false, error: "No payout details saved yet." };
  try {
    const d = JSON.parse(decryptSensitive(r.payout_enc)) as Record<string, string>;
    return { ok: true, text: r.payout_method === "upi" ? `UPI: ${d.upi}` : `${d.holder} · A/c ${d.account} · IFSC ${d.ifsc}` };
  } catch {
    return { ok: false, error: "Couldn't read the saved details." };
  }
}

const Resolve = z.object({ id: z.coerce.number().int().positive(), outcome: z.enum(["release_creator", "refund_brand", "no_action"]), resolution: z.string().trim().min(5, "Write a short resolution note.").max(600) });
export async function resolveDisputeAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const staff = await requirePermission("influencers", "edit");
  const v = Resolve.safeParse({ id: str(fd, "id"), outcome: str(fd, "outcome"), resolution: str(fd, "resolution") });
  if (!v.success) return fail(v.error.issues[0]?.message ?? "Check the form.");
  const d = await one<{ engagement_id: number }>("SELECT engagement_id FROM sky_influencer_disputes WHERE id = ? AND status = 'open'", [v.data.id]);
  if (!d) return fail("That dispute is already resolved.");
  const eid = d.engagement_id;
  await exec("UPDATE sky_influencer_disputes SET status = 'resolved', outcome = ?, resolution = ?, resolved_by = ?, resolved_at = NOW() WHERE id = ?", [v.data.outcome, v.data.resolution, staff.uid, v.data.id]);
  if (v.data.outcome === "release_creator") {
    await exec("UPDATE sky_influencer_engagements SET status = IF(status IN ('completed'), status, 'approved'), approved_at = COALESCE(approved_at, NOW()) WHERE id = ?", [eid]);
    await exec("UPDATE sky_influencer_ledger SET status = 'approved' WHERE engagement_id = ? AND status = 'pending'", [eid]);
    await promoteEarning(eid);
  } else if (v.data.outcome === "refund_brand") {
    await exec("UPDATE sky_influencer_engagements SET status = 'cancelled' WHERE id = ? AND status <> 'completed'", [eid]);
    await exec("UPDATE sky_influencer_ledger SET status = 'void' WHERE engagement_id = ? AND status IN ('pending','approved')", [eid]);
  }
  await logEvent(eid, "staff", "dispute_resolved", `${v.data.outcome.replace("_", " ")} — ${v.data.resolution}`);
  refresh();
  return ok("Dispute resolved");
}

const Settings = z.object({
  fee_percent: z.coerce.number().min(0).max(60),
  brand_gst_percent: z.coerce.number().min(0).max(28),
  min_budget: z.coerce.number().int().min(0).max(1_000_000),
  max_revisions: z.coerce.number().int().min(0).max(10),
  max_creators_per_brief: z.coerce.number().int().min(1).max(25),
});
export async function saveSettingsAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("influencers", "edit");
  const v = Settings.safeParse(Object.fromEntries(Object.keys(Settings.shape).map((k) => [k, str(fd, k)])));
  if (!v.success) return fail(v.error.issues[0]?.message ?? "Check the numbers.");
  for (const [k, val] of Object.entries(v.data)) await exec("INSERT INTO sky_influencer_settings (skey, svalue) VALUES (?, ?) ON DUPLICATE KEY UPDATE svalue = VALUES(svalue)", [k, String(val)]);
  refresh();
  return ok("Settings saved — new fee applies to deals accepted from now on");
}

export async function updateRequestAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("influencers", "edit");
  const status = str(fd, "status");
  if (!["requested", "assigned", "in_progress", "closed"].includes(status)) return fail("Pick a status.");
  await exec("UPDATE sky_influencer_requests SET status = ?, staff_note = ? WHERE id = ?", [status, str(fd, "staff_note").slice(0, 500) || null, Number(str(fd, "id"))]);
  refresh();
  return ok("Request updated");
}
