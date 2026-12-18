"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { createVideoDraft } from "../actions";
import { buildDescription, parseTags } from "../seo";
import { CATEGORIES, LANGS, MAX_DESC, MAX_TITLE } from "../types";

const input = "w-full rounded-xl border border-line bg-white px-3 py-2 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
const label = "mb-1 block text-[12px] font-semibold text-ink";

// Add a video: details first (saved as a draft), then the file is streamed to the server, which sends it on to YouTube.
export function VideoUploadForm({ siteUrl, connected, maxMb }: { siteUrl: string; connected: boolean; maxMb: number }) {
  const { toast } = useToast();
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  function suggest() {
    const f = form.current!;
    const get = (n: string) => (f.elements.namedItem(n) as HTMLInputElement | HTMLTextAreaElement).value;
    const title = get("title").trim();
    if (!title) return toast({ kind: "error", title: "Type the title first." });
    const d = f.elements.namedItem("description") as HTMLTextAreaElement;
    d.value = buildDescription({ title, summary: d.value.split("\n")[0] || title, pageUrl: `${siteUrl}/videos`, siteUrl, tags: parseTags(get("tags")) });
    toast({ kind: "success", title: "Description drafted. Edit the first two lines: they are what people see before “show more”." });
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget;
    const fd = new FormData(f);
    const file = (fd.get("file") as File | null);
    if (!file || !file.size) return toast({ kind: "error", title: "Choose the video file." });
    if (file.size > maxMb * 1048576) return toast({ kind: "error", title: `Files must be ${maxMb} MB or smaller.` });
    setBusy(true);
    fd.delete("file");
    const draft = await createVideoDraft(fd);
    if (!draft.ok || !draft.id) { setBusy(false); return toast({ kind: "error", title: draft.message }); }
    setPct(0);
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", `/api/admin/youtube/file/${draft.id}`);
    xhr.upload.onprogress = (ev) => ev.lengthComputable && setPct(Math.round((ev.loaded / ev.total) * 100));
    xhr.onload = () => {
      setBusy(false); setPct(null);
      let msg = "Upload failed."; let ok = false;
      try { const j = JSON.parse(xhr.responseText); msg = j.message; ok = Boolean(j.ok); } catch { /* keep default */ }
      toast({ kind: ok ? "success" : "error", title: msg });
      if (ok) f.reset();
      router.refresh();
    };
    xhr.onerror = () => { setBusy(false); setPct(null); toast({ kind: "error", title: "The connection dropped. Open the list below and add the video again." }); router.refresh(); };
    xhr.send(file);
  }

  return (
    <form ref={form} onSubmit={submit} className="grid gap-3 md:grid-cols-2">
      <div className="md:col-span-2">
        <label className={label} htmlFor="yt-title">Title <span className="font-normal text-muted">(put the thing people search for first; max {MAX_TITLE})</span></label>
        <input id="yt-title" name="title" required minLength={5} maxLength={MAX_TITLE} className={input} placeholder="e.g. How to start a boutique in Surat: cost, GST and first 30 days" />
      </div>
      <div className="md:col-span-2">
        <div className="flex items-center justify-between"><label className={label} htmlFor="yt-desc">Description</label>
          <button type="button" onClick={suggest} className="mb-1 text-[12px] font-semibold text-brand hover:underline">Draft it for me</button></div>
        <textarea id="yt-desc" name="description" required minLength={30} maxLength={MAX_DESC} rows={7} className={input} placeholder={"First two lines: what the video answers. Then links back to Sky Brand."} />
      </div>
      <div className="md:col-span-2">
        <label className={label} htmlFor="yt-tags">Tags <span className="font-normal text-muted">(comma separated; the first one is your main keyword)</span></label>
        <input id="yt-tags" name="tags" maxLength={480} className={input} placeholder="start a business in India, boutique business, GST registration" />
      </div>
      <div><label className={label} htmlFor="yt-priv">Who can watch</label>
        <select id="yt-priv" name="privacy" className={input} defaultValue="public"><option value="public">Public</option><option value="unlisted">Unlisted (link only)</option><option value="private">Private</option></select></div>
      <div><label className={label} htmlFor="yt-cat">Category</label>
        <select id="yt-cat" name="category" className={input} defaultValue="27">{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></div>
      <div><label className={label} htmlFor="yt-lang">Spoken language</label>
        <select id="yt-lang" name="language" className={input} defaultValue="en">{LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></div>
      <div><label className={label} htmlFor="yt-file">Video file <span className="font-normal text-muted">(MP4, MOV or WebM, up to {maxMb} MB)</span></label>
        <input id="yt-file" name="file" type="file" accept="video/mp4,video/quicktime,video/webm" required className={input} /></div>
      <label className="flex items-center gap-2 text-[13px] md:col-span-2"><input type="checkbox" name="show_on_site" defaultChecked /> Also show it on Sky Brand at /videos (public videos only)</label>
      <div className="flex flex-wrap items-center gap-3 md:col-span-2">
        <button disabled={busy} className="rounded-full bg-brand px-5 py-2.5 text-[13px] font-semibold text-white disabled:opacity-60">{busy ? (pct === null ? "Saving…" : `Uploading ${pct}%`) : "Add video & send to YouTube"}</button>
        {pct !== null && <div className="h-2 w-48 overflow-hidden rounded-full bg-line"><div className="h-full bg-brand transition-all" style={{ width: `${pct}%` }} /></div>}
        {!connected && <span className="text-[12px] text-amber-700">No channel connected yet. The file is kept and sent once you connect.</span>}
      </div>
    </form>
  );
}
