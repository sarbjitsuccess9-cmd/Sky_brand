import type { Metadata } from "next";
import Link from "next/link";
import { query } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { closeRefreshAction, toggleRefreshItemAction } from "@/features/seo/actions";
import { REFRESH_CHECKLIST } from "@/features/seo/daily";
import { Box, Btn } from "@/features/seo/components/AdminBits";

export const metadata: Metadata = { title: "Content & calendar" };

export default async function ContentAdmin({ searchParams }: { searchParams: Promise<{ status?: string; type?: string }> }) {
  const sp = await searchParams;
  const [posts, calendar, refresh] = await Promise.all([
    query<{ id: number; slug: string; type: string; title: string; status: string; published_at: string | null; updated_at: string | null; views: number; category: string }>(
      "SELECT id, slug, type, title, status, published_at, updated_at, views, category FROM sky_posts WHERE (? = '' OR status = ?) AND (? = '' OR type = ?) ORDER BY COALESCE(published_at, created_at) DESC LIMIT 200",
      [sp.status ?? "", sp.status ?? "", sp.type ?? "", sp.type ?? ""],
    ),
    query<{ id: number; title: string; type: string; status: string; d: string }>("SELECT id, title, type, status, DATE(published_at) AS d FROM sky_posts WHERE published_at IS NOT NULL AND published_at > NOW() AND status <> 'draft' ORDER BY published_at LIMIT 60"),
    query<{ id: number; post_id: number; reason: string; checklist: string | null; title: string; slug: string }>("SELECT r.id, r.post_id, r.reason, r.checklist, p.title, p.slug FROM sky_seo_refresh r JOIN sky_posts p ON p.id = r.post_id WHERE r.status = 'open' ORDER BY r.created_at LIMIT 50"),
  ]);
  return (
    <>
      <Box title={`Refresh queue (${refresh.length})`} right={<span className="text-[12px] text-muted">Built daily from posts not edited for N days, past their review date or with low views. Dates never change without a real edit.</span>}>
        {refresh.length === 0 ? <p className="text-[13px] text-muted">Nothing stale right now.</p> : (
          <ul className="space-y-4">{refresh.map((r) => {
            const list = (r.checklist ? (JSON.parse(r.checklist) as typeof REFRESH_CHECKLIST) : REFRESH_CHECKLIST);
            return (
              <li key={r.id} className="rounded-xl border border-line p-3">
                <div className="flex flex-wrap items-center justify-between gap-2"><div><Link href={`/admin/seo/content/${r.post_id}`} className="font-semibold text-brand">{r.title}</Link><p className="text-[12px] text-muted">{r.reason}</p></div>
                  <div className="flex gap-2"><form action={closeRefreshAction}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value="done" /><Btn tone="line">Mark refreshed</Btn></form><form action={closeRefreshAction}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value="dismissed" /><Btn tone="line">Dismiss</Btn></form></div></div>
                <ul className="mt-2 grid gap-1 sm:grid-cols-2">{list.map((i) => <li key={i.key}><form action={toggleRefreshItemAction}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="key" value={i.key} /><button className="flex items-start gap-2 text-left text-[13px]"><span className={`mt-0.5 grid size-4 place-items-center rounded border ${i.done ? "border-ok bg-ok text-white" : "border-line"}`}>{i.done ? "✓" : ""}</span><span className={i.done ? "text-muted line-through" : ""}>{i.label}</span></button></form></li>)}</ul>
              </li>);
          })}</ul>
        )}
      </Box>
      <Box title="Content calendar (scheduled)">
        {calendar.length === 0 ? <p className="text-[13px] text-muted">No scheduled posts. Scheduled posts go live automatically at their date.</p> : <ul className="space-y-1 text-[13px]">{calendar.map((c) => <li key={c.id}><span className="font-mono text-[12px] text-muted">{c.d}</span> <Link href={`/admin/seo/content/${c.id}`} className="text-brand">{c.title}</Link> <span className="text-muted">({c.type})</span></li>)}</ul>}
      </Box>
      <Box title="All content" right={<Link href="/admin/seo/content/new" className="inline-flex h-9 items-center rounded-full bg-brand px-4 text-[13px] font-semibold text-white">New post</Link>}>
        <div className="mb-3 flex flex-wrap gap-2 text-[12px]">{["", "published", "scheduled", "draft"].map((s) => <Link key={s} href={`/admin/seo/content?status=${s}`} className={`rounded-full border px-3 py-1 ${(sp.status ?? "") === s ? "border-brand text-brand" : "border-line"}`}>{s || "all"}</Link>)}{["post", "vlog", "guide", "news"].map((s) => <Link key={s} href={`/admin/seo/content?type=${s}`} className="rounded-full border border-line px-3 py-1">{s}</Link>)}</div>
        <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-[13px]"><thead className="text-[11px] uppercase text-muted"><tr><th className="py-2">Title</th><th>Type</th><th>Status</th><th>Published</th><th>Last real edit</th><th>Views</th></tr></thead>
          <tbody>{posts.map((p) => <tr key={p.id} className="border-t border-line"><td className="py-2"><Link href={`/admin/seo/content/${p.id}`} className="font-medium text-brand">{p.title}</Link></td><td>{p.type}</td><td>{p.status}</td><td>{formatDate(p.published_at)}</td><td>{formatDate(p.updated_at)}</td><td>{p.views}</td></tr>)}</tbody></table></div>
      </Box>
    </>
  );
}
