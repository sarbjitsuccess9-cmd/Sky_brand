import type { Metadata } from "next";
import { query, one } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { isPublicHttpsSite, siteUrl } from "@/features/seo/site";
import { runDailyNowAction, createPostFromQuestionAction } from "@/features/seo/actions";
import { Box, Btn, SevBadge } from "@/features/seo/components/AdminBits";

export const metadata: Metadata = { title: "SEO & content" };

export default async function SeoOverview() {
  const [run, issues, fresh, today, stats] = await Promise.all([
    one<{ run_date: string; finished_at: string | null; summary: string | null }>("SELECT run_date, finished_at, summary FROM sky_seo_runs ORDER BY run_date DESC LIMIT 1"),
    query<{ severity: string; check_key: string; url: string | null; message: string; run_date: string }>("SELECT severity, check_key, url, message, run_date FROM sky_seo_health WHERE run_date = (SELECT MAX(run_date) FROM sky_seo_health) ORDER BY FIELD(severity,'error','warn','info'), check_key LIMIT 120"),
    query<{ url: string; kind: string; first_seen: string }>("SELECT url, kind, first_seen FROM sky_seo_url_state WHERE first_seen > NOW() - INTERVAL 1 DAY ORDER BY first_seen DESC LIMIT 25"),
    query<{ id: number; question: string; topic: string; priority: number; status: string; post_id: number | null }>("SELECT id, question, topic, priority, status, post_id FROM sky_seo_questions WHERE surfaced_on = CURDATE() ORDER BY priority DESC, id"),
    one<{ posts: number; vlogs: number; open_q: number; refresh: number; urls: number; facts_pending: number }>(
      `SELECT (SELECT COUNT(*) FROM sky_posts WHERE status <> 'draft') AS posts, (SELECT COUNT(*) FROM sky_posts WHERE type='vlog' AND status <> 'draft') AS vlogs,
              (SELECT COUNT(*) FROM sky_seo_questions WHERE status='open') AS open_q, (SELECT COUNT(*) FROM sky_seo_refresh WHERE status='open') AS refresh,
              (SELECT COUNT(*) FROM sky_seo_url_state) AS urls, (SELECT COUNT(*) FROM sky_seo_facts WHERE status='pending' OR verify_by < CURDATE()) AS facts_pending`),
  ]);
  const sum = run?.summary ? (JSON.parse(run.summary) as Record<string, string | number>) : null;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        {[["Published content", stats?.posts], ["Vlogs", stats?.vlogs], ["Open questions", stats?.open_q], ["Refresh queue", stats?.refresh], ["Tracked URLs", stats?.urls], ["Facts to verify", stats?.facts_pending]].map(([l, n]) => (
          <div key={l as string} className="rounded-2xl border border-line bg-white p-4"><p className="font-display text-2xl font-bold">{Number(n ?? 0)}</p><p className="text-[12px] text-muted">{l as string}</p></div>
        ))}
      </div>
      <Box title="Daily job" right={<form action={runDailyNowAction}><Btn>Run now</Btn></form>}>
        <p className="text-[13px] text-muted">{run ? <>Last run {formatDate(run.run_date)}{run.finished_at ? "" : " (unfinished)"}. {sum && Object.entries(sum).map(([k, v]) => `${k}: ${v}`).join(" · ")}</> : "Never run yet. Schedule scripts/seo-daily.mjs (see docs/modules/seo.md) or press Run now."}</p>
        <p className="mt-2 text-[12px] text-muted">Site URL <code>{siteUrl()}</code> · IndexNow {process.env.SEO_INDEXNOW_KEY ? (isPublicHttpsSite() ? "ready" : "key set, but the site is not a public https URL, so nothing is sent") : "off (set SEO_INDEXNOW_KEY)"}.</p>
      </Box>
      <Box title="Submit to Google (do these once)">
        <ul className="space-y-1.5 text-[13px]">
          <li><b>Sitemap</b> — Search Console → Sitemaps → add <code>{siteUrl()}/sitemap.xml</code> (an index; it lists every chunk).</li>
          <li><b>Google Shopping</b> — Merchant Center → Products → Feeds → add a scheduled fetch of <code>{siteUrl()}/feeds/google-merchant.xml</code> (refreshes every 30 minutes). Retail, one-time-price products with an image only.</li>
          <li><b>Seller stores</b> — each store lives at <code>&lt;store&gt;.{new URL(siteUrl()).hostname}</code> once wildcard DNS and <code>STORE_SUBDOMAINS=1</code> are set; verify the domain as a Search Console “Domain” property so every store is covered.</li>
        </ul>
      </Box>
      <Box title="Search questions to answer today">
        {today.length === 0 ? <p className="text-[13px] text-muted">The daily job picks five open questions each day.</p> : (
          <ul className="divide-y divide-line">{today.map((q) => (
            <li key={q.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[14px]"><span><span className="font-medium">{q.question}</span> <span className="text-[12px] text-muted">· {q.topic} · priority {q.priority}</span></span>
              {q.status === "open" ? <form action={createPostFromQuestionAction}><input type="hidden" name="id" value={q.id} /><Btn tone="dark">Create post</Btn></form> : <a className="text-[12px] text-brand" href={`/admin/seo/content/${q.post_id}`}>Open draft</a>}</li>))}</ul>
        )}
      </Box>
      <div className="grid gap-5 lg:grid-cols-2">
        <Box title={`New URLs in the last 24 hours (${fresh.length})`}>
          <ul className="space-y-1 text-[12px]">{fresh.map((f) => <li key={f.url} className="truncate"><span className="text-muted">{f.kind}</span> {f.url}</li>)}{fresh.length === 0 && <li className="text-muted">None.</li>}</ul>
        </Box>
        <Box title="SEO health report">
          <ul className="max-h-96 space-y-1.5 overflow-y-auto text-[13px]">{issues.map((i, k) => <li key={k} className="flex gap-2"><SevBadge s={i.severity} /><span><span className="text-muted">{i.check_key}</span> {i.message}{i.url && <> — <code className="text-[11px]">{i.url}</code></>}</span></li>)}{issues.length === 0 && <li className="text-muted">No report yet.</li>}</ul>
        </Box>
      </div>
    </>
  );
}
