import Link from "next/link";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { Badge } from "@/components/ui/Bits";
import { formatDate } from "@/lib/format";
import { siteUrl } from "@/features/seo/site";
import { youtubeConfigured } from "@/features/youtube/api";
import { getChannel, listVideos } from "@/features/youtube/queries";
import { disconnectChannelAction, deleteVideoAction, sendVideoAction, toggleOnSiteAction } from "@/features/youtube/actions";
import { VideoUploadForm } from "@/features/youtube/components/VideoUploadForm";

export const metadata = { title: "Videos & YouTube" };
export const dynamic = "force-dynamic";

const ERR: Record<string, string> = {
  not_configured: "Google sign-in keys are not set on the server (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).",
  denied: "You cancelled on Google's screen, so nothing was connected.",
  state: "That sign-in link expired or was opened in another browser. Try Connect again.",
  token: "Google did not return a token. Try again.",
  no_refresh: "Google did not give long-term access. Remove Sky Brand under your Google Account → Security → Third-party access, then connect again.",
  scope: "The upload permission was not ticked on Google's screen. Connect again and keep every box ticked.",
  no_channel: "That Google account has no YouTube channel yet. Create one at youtube.com first.",
  exchange: "Could not finish the connection with Google. Check the redirect URI and that the YouTube Data API v3 is enabled.",
};
const TONE: Record<string, "ok" | "warn" | "brand" | "sale" | "muted"> = { published: "ok", queued: "warn", uploading: "brand", failed: "sale", draft: "muted" };

const CHECKLIST: [string, string][] = [
  ["Titles", "Put the phrase people type first (“GST registration for small business”), keep under 70 characters so it is not cut off, no clickbait you cannot back up."],
  ["First two lines of the description", "They show before “show more” and are read by search. Answer the question there, then add the link back to the matching Sky Brand page."],
  ["One main keyword per video", "Use it in the title, the first description line, the first tag and say it aloud in the first 30 seconds. Don't repeat the same video for the same keyword."],
  ["Thumbnail", "A real face or product, three to five big words, same style every time. Set it in YouTube Studio (thumbnail upload by API needs a verified channel)."],
  ["Chapters", "Add 00:00 timestamps in the description. They appear as key moments in Google results."],
  ["Playlists", "Group by topic (“Start a business”, “Selling online”, “GST & Udyam”). Watch-time rises when the next video plays automatically."],
  ["Captions & language", "Upload an accurate subtitle file. Add Hindi and regional captions: that is where much of the unserved search demand is."],
  ["Link both ways", "Each video is shown on its own /videos page with VideoObject markup. Link that page from the matching blog post, business idea or state page."],
  ["Shorts", "Cut 30–45 second answers from long videos. They are discovery; the long video is where trust is built."],
  ["Rhythm", "Consistent weekly publishing beats bursts. Reply to every comment in the first hour and pin one that asks the viewer a question."],
  ["Honest expectations", "No one can promise a ranking or a view count. Measure watch time, click-through rate and how many viewers reach Sky Brand (YouTube Studio → Analytics, and Search Console → Performance → Videos)."],
];

export default async function YoutubeAdmin({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("youtube", "view");
  const sp = await searchParams;
  const [channel, videos, canEdit, canDelete] = await Promise.all([getChannel(), listVideos(), can("youtube", "edit"), can("youtube", "delete")]);
  const configured = youtubeConfigured();
  const maxMb = Number(process.env.YOUTUBE_MAX_MB) || 512;
  return (
    <div>
      <PageHeader title="Videos & YouTube" description="Add a video here and it is also published on the Sky Brand YouTube channel, with the right title, description and tags, and it gets its own page on the site." />
      <div className="space-y-5">
        {sp.connected && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-[13px] text-emerald-800">Channel connected. New videos will be sent to it.</p>}
        {sp.error && <p className="rounded-xl bg-red-50 px-4 py-3 text-[13px] text-red-800">{ERR[sp.error] ?? "Something went wrong."}</p>}

        <Panel title="YouTube channel">
          {channel ? (
            <div className="flex flex-wrap items-center justify-between gap-3 text-[14px]">
              <p><b>{channel.channel_title ?? "Channel"}</b> <span className="text-muted">· connected {formatDate(channel.connected_at)}</span></p>
              <div className="flex gap-2">
                {canEdit && <Link href="/api/youtube/connect" className="rounded-full border border-line px-4 py-2 text-[13px] font-semibold hover:border-brand">Switch channel</Link>}
                {canDelete && <ActionForm action={disconnectChannelAction}><SubmitButton size="sm">Disconnect</SubmitButton></ActionForm>}
              </div>
            </div>
          ) : configured ? (
            <div className="flex flex-wrap items-center gap-3 text-[14px]">
              <p className="text-muted">Not connected yet. Sign in with the Google account that owns the channel and allow “upload videos”.</p>
              {canEdit && <Link href="/api/youtube/connect" className="rounded-full bg-brand px-5 py-2.5 text-[13px] font-semibold text-white">Connect YouTube channel</Link>}
            </div>
          ) : (
            <div className="space-y-2 text-[13px] text-muted">
              <p>Google keys are not set on this server yet. To switch publishing on:</p>
              <ol className="list-decimal space-y-1 pl-5">
                <li>Google Cloud Console → your project → enable <b>YouTube Data API v3</b>.</li>
                <li>OAuth consent screen → add the scope <code>youtube.upload</code> (and <code>youtube.readonly</code>); add yourself as a test user while the app is in testing.</li>
                <li>Credentials → OAuth client (Web) → authorised redirect URI <code>{siteUrl()}/api/youtube/callback</code>.</li>
                <li>Set <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> on the server and restart.</li>
              </ol>
            </div>
          )}
          <p className="mt-3 text-[12px] text-muted">Good to know: each upload uses 1,600 of YouTube&rsquo;s 10,000 free daily quota units (about 6 videos a day unless Google raises it). Videos uploaded by an API project that Google has not audited can be locked to private; apply for the audit in the Google Cloud console if that happens.</p>
        </Panel>

        {canEdit && <Panel title="Add a video"><VideoUploadForm siteUrl={siteUrl()} connected={Boolean(channel)} maxMb={maxMb} /></Panel>}

        <Panel title={`Videos (${videos.length})`}>
          {videos.length === 0 ? <p className="text-[13px] text-muted">No videos yet.</p> : (
            <ul className="divide-y divide-line">
              {videos.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold">{v.title}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-muted">
                      <Badge tone={TONE[v.status] ?? "muted"}>{v.status}</Badge>
                      <span>{v.privacy}</span>
                      {v.status === "uploading" && v.file_size ? <span>{Math.min(99, Math.round((Number(v.bytes_sent) / Number(v.file_size)) * 100))}%</span> : null}
                      {v.youtube_id && <a className="text-brand hover:underline" href={`https://www.youtube.com/watch?v=${v.youtube_id}`} target="_blank" rel="noopener noreferrer">Watch on YouTube</a>}
                      {v.status === "published" && v.privacy === "public" && v.show_on_site ? <Link className="text-brand hover:underline" href={`/videos/${v.slug}`}>Site page</Link> : null}
                    </p>
                    {v.error && <p className="mt-1 text-[12px] text-red-700">{v.error}</p>}
                  </div>
                  <div className="flex gap-2">
                    {canEdit && ["queued", "failed", "uploading"].includes(v.status) && v.file_path && <ActionForm action={sendVideoAction}><input type="hidden" name="id" value={v.id} /><SubmitButton size="sm">{v.status === "uploading" ? "Retry if stuck" : "Send to YouTube"}</SubmitButton></ActionForm>}
                    {canEdit && v.status === "published" && <ActionForm action={toggleOnSiteAction}><input type="hidden" name="id" value={v.id} /><SubmitButton size="sm">{v.show_on_site ? "Hide on site" : "Show on site"}</SubmitButton></ActionForm>}
                    {canDelete && v.status !== "uploading" && <ActionForm action={deleteVideoAction}><input type="hidden" name="id" value={v.id} /><SubmitButton size="sm">Remove</SubmitButton></ActionForm>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="YouTube marketing & SEO checklist">
          <ul className="grid gap-3 md:grid-cols-2">
            {CHECKLIST.map(([h, t]) => <li key={h} className="rounded-xl border border-line p-3"><p className="text-[13px] font-semibold">{h}</p><p className="mt-1 text-[12.5px] leading-relaxed text-muted">{t}</p></li>)}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
