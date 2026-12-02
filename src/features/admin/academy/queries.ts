import "server-only";
import { query } from "@/lib/db";

// Admin → Academy: course enrolments (course_enrollments) across every member type.
export type EnrollmentRow = {
  id: number;
  user_role: string;
  user_id: number;
  status: "enrolled" | "pending_payment" | "completed" | "cancelled";
  price: number;
  phone: string | null;
  razorpay_payment_id: string | null;
  created_at: string;
  title: string;
  slug: string;
  member_name: string | null;
  member_email: string | null;
  done_lessons: number;
  lessons: number;
};

// Display name/email per role. Table names are constants; only ids come from the row.
const NAME = `CASE e.user_role
  WHEN 'customer' THEN (SELECT TRIM(CONCAT_WS(' ', firstname, lastname)) FROM client_list WHERE id = e.user_id)
  WHEN 'entrepreneur' THEN (SELECT name FROM eb_vendor_list WHERE id = e.user_id)
  WHEN 'vendor' THEN (SELECT COALESCE(NULLIF(shop_owner, ''), shop_name) FROM vendor_list WHERE id = e.user_id)
  WHEN 'retailer' THEN (SELECT name FROM b_vendor_list WHERE id = e.user_id)
  WHEN 'network' THEN (SELECT name FROM m_vendor_list WHERE id = e.user_id)
  WHEN 'franchise' THEN (SELECT name FROM f_distributor_list WHERE id = e.user_id)
END`;
const EMAIL = `CASE e.user_role
  WHEN 'customer' THEN (SELECT email FROM client_list WHERE id = e.user_id)
  WHEN 'entrepreneur' THEN (SELECT email FROM eb_vendor_list WHERE id = e.user_id)
  WHEN 'vendor' THEN (SELECT email FROM vendor_list WHERE id = e.user_id)
  WHEN 'retailer' THEN (SELECT email FROM b_vendor_list WHERE id = e.user_id)
  WHEN 'network' THEN (SELECT email FROM m_vendor_list WHERE id = e.user_id)
  WHEN 'franchise' THEN (SELECT email FROM f_distributor_list WHERE id = e.user_id)
END`;

export async function listEnrollments(status?: string): Promise<EnrollmentRow[]> {
  const filter = status && ["enrolled", "pending_payment", "completed", "cancelled"].includes(status) ? "WHERE e.status = ?" : "";
  return query<EnrollmentRow>(
    `SELECT e.id, e.user_role, e.user_id, e.status, e.price, e.phone, e.razorpay_payment_id, e.created_at,
            t.title, t.slug, ${NAME} AS member_name, ${EMAIL} AS member_email,
            (SELECT COUNT(*) FROM course_lesson_progress p WHERE p.enrollment_id = e.id) AS done_lessons,
            (SELECT COUNT(*) FROM course_lessons l WHERE l.tutorial_id = e.tutorial_id) AS lessons
     FROM course_enrollments e JOIN tutorials t ON t.id = e.tutorial_id
     ${filter}
     ORDER BY e.status = 'pending_payment' DESC, e.created_at DESC
     LIMIT 300`,
    filter ? [status] : [],
  );
}

export async function enrollmentCounts(): Promise<Record<string, number>> {
  const rows = await query<{ status: string; n: number }>("SELECT status, COUNT(*) AS n FROM course_enrollments GROUP BY status");
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)]));
}
