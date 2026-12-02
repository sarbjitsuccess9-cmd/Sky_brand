"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one, query } from "@/lib/db";
import { env } from "@/lib/env";
import { getSession, type Session } from "@/lib/session";
import { createRazorpayOrder, razorpayEnabled, verifyRazorpaySignature } from "@/features/orders/razorpay";
import { getCourse, getEnrollment, getLessons, hasAccess } from "./queries";

export type EnrollState =
  | {
      error?: string;
      fieldErrors?: { phone?: string };
      pending?: boolean;
      razorpay?: { key: string; orderId: string; amount: number; slug: string; title: string; name: string; email: string };
    }
  | undefined;

const slugSchema = z.string().trim().min(1).max(120).regex(/^[a-z0-9-]+$/);

async function signedIn(next: string): Promise<Session> {
  const s = await getSession();
  if (!s) redirect(`/login?next=${encodeURIComponent(next)}`);
  return s;
}

/** Creates or refreshes the user's enrolment. Payment state never downgrades an active enrolment. */
async function upsertEnrollment(s: Session, tutorialId: number, status: "enrolled" | "pending_payment", price: number, phone: string | null) {
  await exec(
    `INSERT INTO course_enrollments (user_role, user_id, tutorial_id, status, price, phone) VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       price = IF(status IN ('enrolled','completed'), price, VALUES(price)),
       phone = COALESCE(VALUES(phone), phone),
       status = IF(status IN ('enrolled','completed'), status, VALUES(status))`,
    [s.role, s.uid, tutorialId, status, price, phone],
  );
  const row = await one<{ id: number }>("SELECT id FROM course_enrollments WHERE user_role = ? AND user_id = ? AND tutorial_id = ? LIMIT 1", [
    s.role,
    s.uid,
    tutorialId,
  ]);
  return row!.id;
}

/** "Enroll" button on /learn/[slug]. Free → straight into the course. Paid → Razorpay, or a call-back request. */
export async function enrollAction(_prev: EnrollState, form: FormData): Promise<EnrollState> {
  const slug = slugSchema.safeParse(form.get("slug"));
  if (!slug.success) return { error: "We couldn't find that course." };
  const s = await signedIn(`/learn/${slug.data}`);
  const course = await getCourse(slug.data);
  if (!course) return { error: "This course isn't available any more." };

  const existing = await getEnrollment(s, course.id);
  if (hasAccess(existing)) redirect(`/learn/${course.slug}/play`);

  if (course.price <= 0) {
    await upsertEnrollment(s, course.id, "enrolled", 0, null);
    revalidatePath("/learn/my");
    redirect(`/learn/${course.slug}/play`);
  }

  if (razorpayEnabled()) {
    const id = await upsertEnrollment(s, course.id, "pending_payment", course.price, null);
    try {
      const rp = await createRazorpayOrder(course.price, `CRS-${id}`);
      await exec("UPDATE course_enrollments SET razorpay_order_id = ? WHERE id = ? AND user_role = ? AND user_id = ?", [rp.id, id, s.role, s.uid]);
      return { razorpay: { key: env.razorpay.keyId, orderId: rp.id, amount: rp.amount, slug: course.slug, title: course.title, name: s.name, email: s.email } };
    } catch (err) {
      console.error("academy razorpay", err);
      return { error: "Online payment is unavailable right now. Leave your number and we'll call you to enrol." };
    }
  }

  const phone = z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ""))
    .pipe(z.string().regex(/^(\+91)?[6-9]\d{9}$/))
    .safeParse(form.get("phone") ?? "");
  if (!phone.success) return { fieldErrors: { phone: "Enter a 10-digit mobile number so our team can call you." } };
  await upsertEnrollment(s, course.id, "pending_payment", course.price, phone.data);
  revalidatePath("/learn/my");
  return { pending: true };
}

/** Called by the browser after Razorpay checkout succeeds for a course. */
export async function verifyCoursePaymentAction(input: { slug: string; orderId: string; paymentId: string; signature: string }): Promise<{ ok: boolean; error?: string }> {
  const s = await getSession();
  if (!s) return { ok: false, error: "Please sign in again." };
  const course = await getCourse(String(input.slug));
  if (!course) return { ok: false, error: "Course not found." };
  const e = await one<{ id: number; razorpay_order_id: string | null }>(
    "SELECT id, razorpay_order_id FROM course_enrollments WHERE user_role = ? AND user_id = ? AND tutorial_id = ? LIMIT 1",
    [s.role, s.uid, course.id],
  );
  if (!e || e.razorpay_order_id !== input.orderId) return { ok: false, error: "We couldn't match this payment to your enrolment." };
  if (!verifyRazorpaySignature(input.orderId, input.paymentId, input.signature)) return { ok: false, error: "Payment signature check failed." };
  await exec("UPDATE course_enrollments SET status = 'enrolled', razorpay_payment_id = ?, paid_at = NOW() WHERE id = ? AND status = 'pending_payment'", [
    input.paymentId,
    e.id,
  ]);
  revalidatePath("/learn/my");
  return { ok: true };
}

/** "Mark as done" in the lesson player. Completes the course when every lesson is done. */
export async function markLessonDoneAction(form: FormData) {
  const parsed = z
    .object({ slug: slugSchema, lesson: z.coerce.number().int().min(0), next: z.coerce.number().int().min(0).optional() })
    .safeParse({ slug: form.get("slug"), lesson: form.get("lesson"), next: form.get("next") || undefined });
  if (!parsed.success) redirect("/learn");
  const { slug, lesson, next } = parsed.data;
  const s = await signedIn(`/learn/${slug}/play`);
  const course = await getCourse(slug);
  if (!course) redirect("/learn");
  const e = await getEnrollment(s, course.id);
  if (!hasAccess(e)) redirect(`/learn/${slug}`);

  const lessons = await getLessons(course);
  if (!lessons.some((l) => l.id === lesson)) redirect(`/learn/${slug}/play`);

  await exec("INSERT IGNORE INTO course_lesson_progress (enrollment_id, lesson_id) VALUES (?, ?)", [e!.id, lesson]);
  const done = await query<{ lesson_id: number }>("SELECT lesson_id FROM course_lesson_progress WHERE enrollment_id = ?", [e!.id]);
  const doneIds = new Set(done.map((d) => Number(d.lesson_id)));
  const finished = lessons.every((l) => doneIds.has(l.id));
  if (finished) await exec("UPDATE course_enrollments SET status = 'completed', completed_at = COALESCE(completed_at, NOW()) WHERE id = ?", [e!.id]);

  revalidatePath(`/learn/${slug}/play`);
  revalidatePath("/learn/my");
  if (finished) redirect(`/learn/${slug}/play?done=1`);
  redirect(`/learn/${slug}/play${next !== undefined && lessons.some((l) => l.id === next) ? `?l=${next}` : ""}`);
}
