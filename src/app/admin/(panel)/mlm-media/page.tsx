import { readdir } from "node:fs/promises";
import path from "node:path";
import { PageHeader } from "@/features/admin/components/AdminUI";
import { adminAds, adminRequests, adminVideos } from "@/features/mlm/media/queries";
import { AdForm, AddPanel, Badge, RequestRow, RowTools, VideoForm } from "@/features/mlm/media/components/MediaAdmin";

export const metadata = { title: "MLM media" };

/** Files already shipped in public/media/video, offered in the pickers. */
async function library() {
  try {
    return (await readdir(path.join(process.cwd(), "public/media/video"))).filter((f) => /\.(mp4|webm|jpe?g|png|webp)$/i.test(f)).sort().map((f) => `/media/video/${f}`);
  } catch {
    return [];
  }
}

const AUD: Record<string, string> = { all: "Everyone", leaders: "Leaders", new: "New members" };

// Admin → MLM media: the welcome video series members watch in order, and the ad slots on their dashboard. Docs: docs/modules/mlm-member.md
export default async function MlmMediaPage() {
  const [videos, ads, lib, requests] = await Promise.all([adminVideos(), adminAds(), library(), adminRequests()]);
  return (
    <div>
      <PageHeader
        eyebrow="MLM network"
        title="Videos & ads"
        description="Members watch the series in this order; each one unlocks after the one before. Real narrated videos can be uploaded here at any time."
      />

      <h2 className="mb-2 font-display text-lg font-bold">Welcome series</h2>
      <AddPanel title="Add a video to the series">
        <VideoForm library={lib} nextOrder={(videos.at(-1)?.sort_order ?? 0) + 10} />
      </AddPanel>
      <div className="space-y-3">
        {videos.map((v, i) => (
          <article key={v.id} className={`rounded-2xl border bg-white p-4 ${v.is_active ? "border-line" : "border-dashed border-line opacity-75"}`}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="grid size-7 place-items-center rounded-full bg-brand text-[12px] font-bold text-white">{i + 1}</span>
                <p className="truncate text-[14px] font-semibold">{v.title}</p>
                {v.is_active ? <Badge tone="ok">Live</Badge> : <Badge tone="muted">Hidden</Badge>}
                <Badge tone="brand">{AUD[v.audience]}</Badge>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[12.5px] text-muted">{v.viewers} started · {v.completions} finished</span>
                <RowTools table="video" id={v.id} first={i === 0} last={i === videos.length - 1} label={v.title} />
              </div>
            </div>
            <VideoForm v={v} library={lib} />
          </article>
        ))}
        {videos.length === 0 && <p className="text-[13px] text-muted">No videos yet. The welcome panel stays hidden until you add one.</p>}
      </div>

      <h2 className="mb-2 mt-10 font-display text-lg font-bold">Dashboard ads</h2>
      <AddPanel title="Create an ad">
        <AdForm library={lib} nextOrder={(ads.at(-1)?.sort_order ?? 0) + 10} />
      </AddPanel>
      <div className="space-y-3">
        {ads.map((a, i) => (
          <article key={a.id} className={`rounded-2xl border bg-white p-4 ${a.is_active ? "border-line" : "border-dashed border-line opacity-75"}`}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <p className="truncate text-[14px] font-semibold">{a.title}</p>
                {a.is_active ? <Badge tone="ok">Live</Badge> : <Badge tone="muted">Hidden</Badge>}
                <Badge tone="brand">{AUD[a.audience]}</Badge>
                <Badge tone="muted">{a.kind}</Badge>
              </div>
              <RowTools table="ad" id={a.id} first={i === 0} last={i === ads.length - 1} label={a.title} />
            </div>
            <AdForm a={a} library={lib} />
          </article>
        ))}
        {ads.length === 0 && <p className="text-[13px] text-muted">No ads yet.</p>}
      </div>

      <h2 className="mb-2 mt-10 font-display text-lg font-bold">Account requests</h2>
      <p className="mb-2 text-[13px] text-muted">Members ask to transfer ownership or close their account from their profile. Approving a closure only schedules the clean-up 15 days out.</p>
      <div className="space-y-3">
        {requests.map((r) => (
          <RequestRow key={r.id} r={r} />
        ))}
        {requests.length === 0 && <p className="text-[13px] text-muted">No requests.</p>}
      </div>
    </div>
  );
}
