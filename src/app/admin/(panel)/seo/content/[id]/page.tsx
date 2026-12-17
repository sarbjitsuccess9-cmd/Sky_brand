import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPostById, POST_TYPES } from "@/features/seo/queries";
import { deletePostAction, savePostAction } from "@/features/seo/actions";
import { faqToText } from "@/features/seo/contentUtil";
import { Box, Btn, F, inputCls } from "@/features/seo/components/AdminBits";

export const metadata: Metadata = { title: "Edit content" };

export default async function PostEditor({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const isNew = id === "new";
  const p = isNew ? null : await getPostById(Number(id));
  if (!isNew && !p) notFound();
  const dt = (v: string | null | undefined) => (v ? v.replace(" ", "T").slice(0, 16) : "");
  return (
    <form action={savePostAction} className="space-y-5">
      <input type="hidden" name="id" value={p?.id ?? 0} />
      {sp.saved && <p className="rounded-xl bg-ok/10 p-3 text-[13px] text-ok">Saved. “Last updated” only changes when the content itself changed.</p>}
      <Box title={p ? `Edit: ${p.title}` : "New post"} right={p && <Link href={`/blog/preview/${p.slug}`} target="_blank" className="text-[13px] text-brand">Preview →</Link>}>
        <div className="grid gap-3 md:grid-cols-3">
          <F label="Title" className="md:col-span-2"><input name="title" required defaultValue={p?.title} className={inputCls} /></F>
          <F label="Type"><select name="type" defaultValue={p?.type ?? "post"} className={inputCls}>{POST_TYPES.map((t) => <option key={t}>{t}</option>)}</select></F>
          <F label="Slug" hint="Leave blank to build it from the title"><input name="slug" defaultValue={p?.slug} className={inputCls} /></F>
          <F label="Category"><input name="category" defaultValue={p?.category ?? "Getting started"} className={inputCls} /></F>
          <F label="Tags (comma list)"><input name="tags" defaultValue={p?.tags.join(", ")} className={inputCls} /></F>
          <F label="Primary keyword / question"><input name="primary_keyword" defaultValue={p?.primary_keyword ?? ""} className={inputCls} /></F>
          <F label="Search intent"><select name="search_intent" defaultValue={p?.search_intent ?? "informational"} className={inputCls}>{["informational", "commercial", "transactional", "navigational"].map((t) => <option key={t}>{t}</option>)}</select></F>
          <F label="Author"><input name="author_name" defaultValue={p?.author_name ?? "Sky Brand team"} className={inputCls} /></F>
          <F label="Summary (meta description, 120-160 chars)" className="md:col-span-3"><textarea name="summary" rows={2} defaultValue={p?.summary ?? ""} className={inputCls} /></F>
          <F label="Key takeaways (one per line)" className="md:col-span-3"><textarea name="takeaways" rows={4} defaultValue={p?.takeaways.join("\n")} className={inputCls} /></F>
          <F label="Body (markdown-lite: ## headings, - lists, 1. steps, | tables |, **bold**, [links](/path))" className="md:col-span-3"><textarea name="body" rows={18} defaultValue={p?.body ?? ""} className={`${inputCls} font-mono text-[13px]`} /></F>
          <F label="Questions answered (Q: … / A: … blocks separated by a blank line)" className="md:col-span-3"><textarea name="faq" rows={6} defaultValue={faqToText(p?.faq ?? [])} className={`${inputCls} font-mono text-[13px]`} /></F>
        </div>
      </Box>
      <Box title="Video and transcript">
        <div className="grid gap-3 md:grid-cols-3">
          <F label="Video URL"><input name="video_url" defaultValue={p?.video_url ?? ""} className={inputCls} placeholder="/media/video/…mp4" /></F>
          <F label="Poster image"><input name="poster" defaultValue={p?.poster ?? ""} className={inputCls} /></F>
          <F label="Duration (seconds)"><input name="duration_sec" type="number" defaultValue={p?.duration_sec ?? ""} className={inputCls} /></F>
          <F label="Hero image"><input name="hero_image" defaultValue={p?.hero_image ?? ""} className={inputCls} /></F>
          <F label="Transcript (paragraphs separated by blank lines; shown beside the video, in the HTML)" className="md:col-span-3"><textarea name="transcript" rows={10} defaultValue={p?.transcript ?? ""} className={inputCls} /></F>
        </div>
      </Box>
      <Box title="Publishing">
        <div className="grid gap-3 md:grid-cols-4">
          <F label="Status"><select name="status" defaultValue={p?.status ?? "draft"} className={inputCls}>{["draft", "scheduled", "published"].map((t) => <option key={t}>{t}</option>)}</select></F>
          <F label="Publish at" hint="Future date + scheduled/published = goes live automatically"><input type="datetime-local" name="published_at" defaultValue={dt(p?.published_at)} className={inputCls} /></F>
          <F label="Review due"><input type="date" name="review_due_at" defaultValue={p?.review_due_at?.slice(0, 10) ?? ""} className={inputCls} /></F>
          <F label="Canonical (path, optional)"><input name="canonical_url" defaultValue={p?.canonical_url ?? ""} className={inputCls} /></F>
          <F label="State (optional)"><input name="state" defaultValue={p?.state ?? ""} className={inputCls} /></F>
          <F label="City (optional)"><input name="city" defaultValue={p?.city ?? ""} className={inputCls} /></F>
          <F label="Author title"><input name="author_title" defaultValue={p?.author_title ?? ""} className={inputCls} /></F>
        </div>
        <p className="mt-3 text-[12px] text-muted">Last real edit: {p?.updated_at ?? "—"} · Reading time {p?.reading_minutes ?? 1} min · Views {p?.views ?? 0}</p>
        <div className="mt-4 flex gap-2"><Btn>Save</Btn></div>
      </Box>
      {p && <button formAction={deletePostAction} formNoValidate className="text-[12px] text-sale underline">Unpublish (move to draft)</button>}
    </form>
  );
}
