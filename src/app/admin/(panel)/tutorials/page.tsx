import Link from "next/link";
import { Clock, ExternalLink, PlayCircle } from "lucide-react";
import { listTutorials } from "@/features/admin/queries";
import { PageHeader, Thumb } from "@/features/admin/components/AdminUI";
import { AddPanel, TutorialDelete, TutorialForm } from "@/features/admin/components/ContentForms";
import { Badge } from "@/components/ui/Bits";

export const metadata = { title: "Tutorials" };

export default async function TutorialsPage() {
  const tutorials = await listTutorials();
  return (
    <div>
      <PageHeader title="Tutorials" description={`${tutorials.length} lessons in the learning centre (/learn and Engine → Learn).`} />
      <AddPanel title="Write a new tutorial">
        <TutorialForm />
      </AddPanel>
      <div className="space-y-3">
        {tutorials.map((t) => (
          <details key={t.id} className="group rounded-2xl border border-line bg-white">
            <summary className="flex cursor-pointer list-none items-center gap-3 p-3 marker:hidden">
              <Thumb src={t.thumbnail} className="h-12 w-16 rounded-lg" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold">{t.title}</p>
                <p className="flex flex-wrap items-center gap-x-2 text-[12px] text-muted">
                  <span>{t.category}</span>·<span className="capitalize">{t.level}</span>·
                  <span className="inline-flex items-center gap-1"><Clock className="size-3" /> {t.duration_min} min</span>
                  {t.video_url && (
                    <span className="inline-flex items-center gap-1 text-brand"><PlayCircle className="size-3" /> video</span>
                  )}
                </p>
              </div>
              {t.status ? <Badge tone="ok">Published</Badge> : <Badge tone="muted">Draft</Badge>}
              <Link href={`/learn/${t.slug}`} target="_blank" className="hidden size-8 place-items-center rounded-full text-muted hover:bg-mist hover:text-ink sm:grid" aria-label="Open lesson">
                <ExternalLink className="size-4" />
              </Link>
              <span className="text-[12px] font-semibold text-brand group-open:hidden">Edit</span>
              <span className="hidden text-[12px] font-semibold text-muted group-open:inline">Close</span>
            </summary>
            <div className="border-t border-line p-4">
              <TutorialForm t={t} />
              <div className="mt-3 flex justify-end border-t border-line pt-3">
                <TutorialDelete id={t.id} />
              </div>
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
