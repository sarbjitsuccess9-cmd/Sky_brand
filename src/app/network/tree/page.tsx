import { notFound } from "next/navigation";
import { requireRole } from "@/lib/session";
import { env } from "@/lib/env";
import { getMemberSummary, getTree, inDownline } from "@/features/mlm/queries";
import { NetworkTree } from "@/features/mlm/components/NetworkTree";
import { PageTitle } from "@/features/mlm/components/ui";

export const metadata = { title: "My network" };

export default async function TreePage({ searchParams }: { searchParams: Promise<{ root?: string; levels?: string }> }) {
  const s = await requireRole("network", "/network/tree");
  const sp = await searchParams;
  const rootId = Number(sp.root) || s.uid;
  if (rootId !== s.uid && !(await inDownline(s.uid, rootId))) notFound(); // only your own downline
  const levels = Math.min(6, Math.max(2, Number(sp.levels) || 4));
  const [tree, me] = await Promise.all([getTree(rootId, levels), getMemberSummary(s.uid)]);
  if (!tree || !me) notFound();
  return (
    <>
      <PageTitle eyebrow={rootId === s.uid ? "Your network" : `Viewing ${tree.code}`} title={rootId === s.uid ? "Every seat grows" : `${tree.name.split(" ")[0]}'s network,`} accent={rootId === s.uid ? "upward." : "upward."}>
        <div className="flex gap-1.5 text-[12px] font-semibold">
          {[3, 4, 5, 6].map((l) => (
            <a key={l} href={`/network/tree?${rootId !== s.uid ? `root=${rootId}&` : ""}levels=${l}`} className={`rounded-full px-3 py-1.5 ${l === levels ? "bg-white text-ink" : "bg-white/10 text-white/70"}`}>
              {l} levels
            </a>
          ))}
        </div>
      </PageTitle>
      <NetworkTree tree={tree} levels={levels} viewerCode={me.code} inviteBase={`${env.appUrl}/signup?as=network`} isViewerRoot={rootId === s.uid} />
      <p className="mt-3 text-center text-[12.5px] text-white/45">Drag to move · scroll or use + / − to zoom · tap anyone to see their team · tap an open seat to invite into it</p>
    </>
  );
}
