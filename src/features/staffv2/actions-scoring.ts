"use server";

import { exec, one } from "@/lib/db";
import { field } from "@/lib/utils";
import { audit } from "@/features/admin/audit";
import { notify } from "@/features/notifications/notify";
import type { ActionResult } from "@/features/admin/types";
import { actor, fail, int, mayManage, num, ok } from "./common";
import { periodOf, refreshScores } from "./scoring";

const P = "/admin/scoring";

export async function recomputeScores(): Promise<ActionResult> {
  await actor("scoring", "edit");
  const r = await refreshScores(periodOf());
  await audit({ action: "scoring.recompute", module: "scoring", detail: `${r.people} people` });
  return ok(`Scores recomputed for ${r.people} people.`, P);
}

export async function saveWeights(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor("scoring", "edit");
  const keys = fd.getAll("metric_key").map(String);
  let total = 0;
  const rows = keys.map((k) => ({ k, w: Math.max(0, Math.min(100, num(fd, `w_${k}`))), t: Math.max(0, num(fd, `t_${k}`)), on: field(fd, `on_${k}`) ? 1 : 0 }));
  for (const r of rows) if (r.on) total += r.w;
  if (total <= 0) return fail("At least one measure needs a weight above zero.");
  for (const r of rows) await exec("UPDATE sky_score_weights SET weight = ?, target_value = ?, enabled = ? WHERE metric_key = ?", [r.w, r.t, r.on, r.k]);
  await audit({ action: "scoring.weights", module: "scoring", detail: rows.map((r) => `${r.k}=${r.on ? r.w : "off"}`).join(", ").slice(0, 400) });
  return ok(`Formula saved. Weights add to ${Math.round(total)} — they are rescaled to 100% when scores are worked out.`, P);
}

export async function saveTarget(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor("scoring", "edit");
  const pos = int(fd, "position_id");
  const key = field(fd, "metric_key");
  if (!pos || !(await one("SELECT metric_key FROM sky_score_weights WHERE metric_key = ?", [key]))) return fail("Pick a position and a measure.");
  const raw = field(fd, "target_value");
  if (raw === "") await exec("DELETE FROM sky_position_targets WHERE position_id = ? AND metric_key = ?", [pos, key]);
  else await exec("INSERT INTO sky_position_targets (position_id, metric_key, target_value) VALUES (?,?,?) ON DUPLICATE KEY UPDATE target_value = VALUES(target_value)", [pos, key, num(fd, "target_value")]);
  await audit({ action: "scoring.target", module: "scoring", detail: `${key} for position ${pos}` });
  return ok("Target saved.", P);
}

export async function saveBadge(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor("scoring", "edit");
  const key = field(fd, "badge_key").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 30);
  const label = field(fd, "label").slice(0, 80);
  const rule = ["min_score", "top_n", "min_csat", "min_reviews"].includes(field(fd, "rule_type")) ? field(fd, "rule_type") : "min_score";
  if (!key || !label) return fail("A badge needs a short key and a name.");
  await exec(
    "INSERT INTO sky_badges (badge_key, label, description, rule_type, rule_value, tone, is_active) VALUES (?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE label = VALUES(label), description = VALUES(description), rule_type = VALUES(rule_type), rule_value = VALUES(rule_value), is_active = VALUES(is_active)",
    [key, label, field(fd, "description").slice(0, 250) || null, rule, num(fd, "rule_value"), "gold", field(fd, "inactive") ? 0 : 1],
  );
  await audit({ action: "scoring.badge", module: "scoring", detail: label });
  return ok("Badge saved. It is awarded when scores are next recomputed.", P);
}

/** A superior or QA reviewer rates someone's work (1–5) with a comment; feeds the QA metric and is on their record. */
export async function addInternalReview(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("scoring", "edit");
  const target = int(fd, "staff_id");
  const rating = int(fd, "rating");
  if (rating < 1 || rating > 5) return fail("Give 1 to 5 stars.");
  const why = mayManage(g, target);
  if (why) return fail(why);
  const comment = field(fd, "comment").slice(0, 800);
  if (comment.length < 5) return fail("Add a line on what you saw — it helps them improve.");
  const kind = field(fd, "kind") === "qa" ? "qa" : "internal";
  await exec("INSERT INTO sky_agent_reviews (kind, staff_id, subject_type, subject_id, rating, comment, reviewer_role, reviewer_id, status, submitted_at) VALUES (?,?,?,?,?,?, 'admin', ?, 'submitted', NOW())", [kind, target, field(fd, "subject_type").slice(0, 30) || null, field(fd, "subject_id").slice(0, 64) || null, rating, comment, g.uid]);
  await audit({ action: "scoring.review", module: "scoring", targetType: "staff", targetId: target, detail: `${kind} ${rating}/5` });
  await notify({ to: { role: "admin", id: target }, topic: "account", title: "You received a review", body: `${rating} of 5 stars: ${comment.slice(0, 120)}`, link: "/admin/desk" }).catch(() => undefined);
  return ok("Review saved.", P);
}
