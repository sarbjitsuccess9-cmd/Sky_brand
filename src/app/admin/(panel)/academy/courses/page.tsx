import Link from "next/link";
import { Plus, Star } from "lucide-react";
import { Badge } from "@/components/ui/Bits";
import { LinkTabs, PageHeader, Table, td, th } from "@/features/admin/components/AdminUI";
import { accessBadge } from "@/features/learn/access-label";
import { adminCourses } from "@/features/learn/admin/queries";
import { requireRole } from "@/lib/session";

export const metadata = { title: "Academy courses" };

export default async function AcademyCoursesPage() {
  await requireRole("admin", "/admin/academy/courses");
  const courses = await adminCourses();
  return (
    <div>
      <PageHeader
        title="Degrees & courses"
        description="Create courses and degrees, choose who can learn them (free, paid, included in a plan, members only), set the help channels, upload videos and decide when a lesson counts as complete."
        actions={<Link href="/admin/academy/courses/new" className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-600"><Plus className="size-4" /> New course or degree</Link>}
      />
      <LinkTabs active="courses" items={[{ key: "courses", href: "/admin/academy/courses", label: "Courses", count: courses.length }, { key: "enrol", href: "/admin/academy", label: "Enrolments" }]} />
      <Table head={<><th className={th}>Course</th><th className={th}>Access</th><th className={th}>Lessons</th><th className={th}>Learners</th><th className={th}>Rating</th><th className={th}>Status</th></>}>
        {courses.map((c) => (
          <tr key={c.id}>
            <td className={td}>
              <Link href={`/admin/academy/courses/${c.id}`} className="font-semibold hover:text-brand">{c.title}</Link>
              <p className="text-[12px] text-muted">{c.kind === "degree" ? "Degree" : c.category} · /learn/{c.slug}</p>
            </td>
            <td className={td}><Badge tone={c.access === "free" ? "ok" : "brand"}>{accessBadge(c).label}</Badge></td>
            <td className={td}>{c.lessons}</td>
            <td className={td}>{c.learners}</td>
            <td className={td}>{c.rating_count ? <span className="inline-flex items-center gap-1"><Star className="size-3.5 fill-gold text-gold" />{c.rating_avg.toFixed(1)} ({c.rating_count})</span> : "—"}</td>
            <td className={td}>{c.status ? <Badge tone="ok">Live</Badge> : <Badge tone="muted">Hidden</Badge>}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
