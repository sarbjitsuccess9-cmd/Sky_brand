import "server-only";
import { randomBytes } from "node:crypto";
import { exec, one, query } from "@/lib/db";
import type { Session } from "@/lib/session";
import { getEntrepreneur } from "@/features/accounts/entrepreneurs";
import { planAtLeast, type PlanTier } from "@/features/home/planRank";
import { planName } from "./access-label";
import { degreeCourses, degreesOfCourse, getEnrollment, hasAccess, type Course, type Enrollment } from "./queries";
import { notifyCertificate } from "@/features/notifications/events";

// Who may start a course, how an enrolment is created, and what happens when it finishes. Pure SQL helpers; actions.ts calls these.

export type Via = "free" | "plan" | "members";
export type AccessState =
  | { kind: "guest" }
  | { kind: "enrolled"; status: "enrolled" | "completed" }
  | { kind: "pending" }
  | { kind: "enrol"; via: Via }
  | { kind: "buy" }
  | { kind: "locked"; message: string; href: string; cta: string };

/** Does this member get the course without paying? (free · member type listed · entrepreneur plan high enough) */
export async function qualifies(c: Course, s: Session | null): Promise<{ ok: boolean; via: Via | null }> {
  if (!s) return { ok: false, via: null };
  if (c.access === "free") return { ok: true, via: "free" };
  if (c.members_roles.includes(s.role)) return { ok: true, via: "members" };
  if (c.access === "included_in_plan" && s.role === "entrepreneur" && c.min_plan) {
    const me = await getEntrepreneur(s.uid);
    if (planAtLeast(me?.subscription_plan, c.min_plan as PlanTier)) return { ok: true, via: "plan" };
  }
  return { ok: false, via: null };
}

/** Creates (or re-activates) an enrolment. Validity starts now. */
export async function grant(s: Pick<Session, "role" | "uid">, c: Course, source: string | null): Promise<void> {
  const days = c.validity_days;
  await exec(
    `INSERT INTO course_enrollments (user_role, user_id, tutorial_id, status, source, price, expires_at)
     VALUES (?, ?, ?, 'enrolled', ?, 0, IF(? IS NULL, NULL, NOW() + INTERVAL ? DAY))
     ON DUPLICATE KEY UPDATE
       status = IF(status = 'completed' AND (expires_at IS NULL OR expires_at >= NOW()), status, 'enrolled'),
       source = VALUES(source),
       expires_at = IF(status IN ('enrolled','completed') AND (expires_at IS NULL OR expires_at >= NOW()), expires_at, VALUES(expires_at))`,
    [s.role, s.uid, c.id, source, days, days],
  );
}

/** Creates the pending row a purchase refers to (refId of the "course" payment). Returns its id. */
export async function startPurchase(s: Pick<Session, "role" | "uid">, c: Course): Promise<number> {
  await exec(
    `INSERT INTO course_enrollments (user_role, user_id, tutorial_id, status, price) VALUES (?, ?, ?, 'pending_payment', ?)
     ON DUPLICATE KEY UPDATE
       price = IF(status IN ('enrolled','completed') AND (expires_at IS NULL OR expires_at >= NOW()), price, VALUES(price)),
       expires_at = IF(status IN ('enrolled','completed') AND (expires_at IS NULL OR expires_at >= NOW()), expires_at, NULL),
       status = IF(status IN ('enrolled','completed') AND (expires_at IS NULL OR expires_at >= NOW()), status, 'pending_payment')`,
    [s.role, s.uid, c.id, c.price],
  );
  return (await one<{ id: number }>("SELECT id FROM course_enrollments WHERE user_role = ? AND user_id = ? AND tutorial_id = ?", [s.role, s.uid, c.id]))!.id;
}

/** After payment / staff confirmation: start the validity clock and, for a degree, open every course inside it. */
export async function settle(s: Pick<Session, "role" | "uid">, c: Course, e: Enrollment | null): Promise<Enrollment | null> {
  if (!e || !hasAccess(e)) return e;
  if (c.validity_days && !e.expires_at) {
    await exec("UPDATE course_enrollments SET expires_at = NOW() + INTERVAL ? DAY WHERE id = ? AND expires_at IS NULL", [c.validity_days, e.id]);
  }
  if (c.kind === "degree") for (const m of await degreeCourses(c.id)) await grant(s, m, `degree:${c.id}`);
  return e;
}

export async function accessState(c: Course, s: Session | null): Promise<{ state: AccessState; enrollment: Enrollment | null }> {
  if (!s) return { state: { kind: "guest" }, enrollment: null };
  let e = await getEnrollment(s, c.id);
  if (hasAccess(e)) {
    e = await settle(s, c, e);
    return { state: { kind: "enrolled", status: e!.status === "completed" ? "completed" : "enrolled" }, enrollment: e };
  }
  if (e?.status === "pending_payment") return { state: { kind: "pending" }, enrollment: e };
  const q = await qualifies(c, s);
  if (q.ok && q.via !== "free") {
    await grant(s, c, q.via);
    e = await settle(s, c, await getEnrollment(s, c.id));
    return { state: { kind: "enrolled", status: "enrolled" }, enrollment: e };
  }
  if (q.ok) return { state: { kind: "enrol", via: "free" }, enrollment: e };
  if (c.price > 0) return { state: { kind: "buy" }, enrollment: e };
  if (c.access === "included_in_plan") return { state: { kind: "locked", message: `Included free in ${planName(c.min_plan)} and above.`, href: "/you#plans", cta: "See plans" }, enrollment: e };
  return { state: { kind: "locked", message: "This course is for our members.", href: s.role === "customer" ? "/signup?as=network" : "/network", cta: "Become a member" }, enrollment: e };
}

/* ---------- Finishing ---------- */

export async function issueCertificate(s: Pick<Session, "role" | "uid" | "name">, enrollmentId: number, tutorialId: number): Promise<string> {
  const have = await one<{ code: string }>("SELECT code FROM course_certificates WHERE enrollment_id = ?", [enrollmentId]);
  if (have) return have.code;
  const code = `SKY-${randomBytes(5).toString("hex").toUpperCase()}`;
  await exec(
    "INSERT IGNORE INTO course_certificates (code, enrollment_id, tutorial_id, user_role, user_id, holder_name) VALUES (?, ?, ?, ?, ?, ?)",
    [code, enrollmentId, tutorialId, s.role, s.uid, s.name || "Sky Brand learner"],
  );
  return (await one<{ code: string }>("SELECT code FROM course_certificates WHERE enrollment_id = ?", [enrollmentId]))!.code;
}

/** Marks an enrolment completed, issues the certificate and rolls the result up into any degree the learner is taking. */
export async function finishCourse(s: Pick<Session, "role" | "uid" | "name">, c: Course, enrollmentId: number): Promise<string | null> {
  await exec("UPDATE course_enrollments SET status = 'completed', completed_at = COALESCE(completed_at, NOW()) WHERE id = ?", [enrollmentId]);
  const code = c.has_certificate ? await issueCertificate(s, enrollmentId, c.id) : null;
  if (code) await notifyCertificate(s.role, s.uid, c.title, code);
  if (c.kind === "course") {
    for (const d of await degreesOfCourse(c.id)) {
      const de = await getEnrollment(s, d.id);
      if (!hasAccess(de) || de!.status === "completed") continue;
      const members = await degreeCourses(d.id);
      const done = await query<{ n: number }>(
        `SELECT COUNT(*) AS n FROM course_enrollments WHERE user_role = ? AND user_id = ? AND status = 'completed' AND tutorial_id IN (SELECT course_id FROM degree_courses WHERE degree_id = ?)`,
        [s.role, s.uid, d.id],
      );
      if (members.length && Number(done[0]?.n) >= members.length) await finishCourse(s, d, de!.id);
    }
  }
  return code;
}
