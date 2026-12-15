"use server";

import { revalidatePath } from "next/cache";
import { claimOffer, declineOffer, requestIntro } from "../admin/core";
import { sessionMember, type Member } from "../member";
import { fail, ok, type ActionResult } from "../types";

// Member actions for Sky-sent leads. The member is always read from the session; the offer id is checked against it in SQL.
async function me(): Promise<Member | null> {
  return sessionMember();
}
const viewer = (m: Member) => ({ role: m.role, id: m.id, name: m.name });
const refresh = (m: Member) => {
  revalidatePath(m.basePath);
  revalidatePath("/engine/growth");
};

export async function claimSkyLeadAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const m = await me();
  if (!m) return fail("Please sign in again.");
  const r = await claimOffer(viewer(m), Number(fd.get("offer")) || 0);
  refresh(m);
  if (!r.ok) return fail(r.error);
  return ok(r.masked ? "It's yours — tap “Introduce us” and Sky will connect you" : "It's yours — contact details are open", r.memberLeadId);
}

export async function declineSkyLeadAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const m = await me();
  if (!m) return fail("Please sign in again.");
  const r = await declineOffer(viewer(m), Number(fd.get("offer")) || 0, String(fd.get("reason") ?? "").slice(0, 160));
  refresh(m);
  return r.ok ? ok("Passed — we'll offer it to someone else") : fail(r.error ?? "Could not do that.");
}

export async function introSkyLeadAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const m = await me();
  if (!m) return fail("Please sign in again.");
  const r = await requestIntro(viewer(m), Number(fd.get("offer")) || 0);
  refresh(m);
  return r.ok ? ok("Asked the Sky team to connect you — they'll be in touch") : fail(r.error ?? "Could not do that.");
}
