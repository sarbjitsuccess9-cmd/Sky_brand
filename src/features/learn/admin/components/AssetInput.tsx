"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { Input } from "@/components/ui/Form";
import { Label } from "@/components/ui/Form";

/** URL box + library picker + Upload button (reuses the staff upload endpoint of Admin → MLM media; videos up to 150 MB). */
export function AssetInput({ name, label, defaultValue, library, accept, listId }: { name: string; label: string; defaultValue?: string | null; library: string[]; accept: string; listId: string }) {
  const [value, setValue] = useState(defaultValue ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const upload = async (f: File) => {
    setBusy(true);
    setErr(null);
    const fd = new FormData();
    fd.set("file", f);
    try {
      const r = await fetch("/api/admin/mlm-media/upload", { method: "POST", body: fd });
      const j = (await r.json()) as { url?: string; error?: string };
      if (j.url) setValue(j.url);
      else setErr(j.error ?? "Upload failed.");
    } catch {
      setErr("Upload failed. Check your connection.");
    }
    setBusy(false);
  };
  const isVideo = /\.(mp4|webm|mov)$/i.test(value);
  return (
    <div>
      <Label>{label}</Label>
      <div className="flex gap-2">
        <Input name={name} value={value} onChange={(e) => setValue(e.target.value)} list={listId} placeholder="/media/video/city.mp4 or upload →" />
        <datalist id={listId}>{library.map((l) => <option key={l} value={l} />)}</datalist>
        <input ref={file} type="file" accept={accept} className="sr-only" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <button type="button" onClick={() => file.current?.click()} disabled={busy} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-[13px] font-semibold hover:border-ink">
          <Upload className="size-4" /> {busy ? "Uploading…" : "Upload"}
        </button>
      </div>
      {err && <p className="mt-1 text-[12px] text-sale">{err}</p>}
      {value && (isVideo ? <video src={value} muted controls className="mt-2 aspect-video w-48 rounded-lg bg-black" /> : /\.(jpe?g|png|webp|gif|svg)$/i.test(value) ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={value} alt="" className="mt-2 h-20 rounded-lg object-cover" /> : null)}
    </div>
  );
}
