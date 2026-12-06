"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Check, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/Form";
import { Badge } from "@/components/ui/Bits";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { AddPanel } from "@/features/admin/components/ContentForms";
import { deleteMediaAction, moveMediaAction, saveAdAction, saveVideoAction, type MediaState } from "../adminActions";
import type { AdRow, VideoRow } from "../queries";

const AUDIENCES = [
  ["all", "Everyone"],
  ["leaders", "Leaders (ranked, or 3+ people joined with their ID)"],
  ["new", "New members (first 30 days)"],
] as const;

/** A URL box with a library dropdown and an Upload button (posts to /api/admin/mlm-media/upload). */
function AssetField({ name, label, value, onChange, library, accept, listId }: { name: string; label: string; value: string; onChange: (v: string) => void; library: string[]; accept: string; listId: string }) {
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const upload = async (f: File) => {
    setBusy(true);
    setErr(null);
    const fd = new FormData();
    fd.set("file", f);
    try {
      const r = await fetch("/api/admin/mlm-media/upload", { method: "POST", body: fd });
      const j = (await r.json()) as { url?: string; error?: string };
      if (j.url) onChange(j.url);
      else setErr(j.error ?? "Upload failed.");
    } catch {
      setErr("Upload failed. Check your connection and the file size.");
    }
    setBusy(false);
  };
  return (
    <Field label={label} error={err}>
      <div className="flex gap-2">
        <Input name={name} value={value} onChange={(e) => onChange(e.target.value)} list={listId} placeholder="/media/video/city.mp4 or https://…" />
        <input ref={file} type="file" accept={accept} className="sr-only" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <Button type="button" variant="outline" disabled={busy} onClick={() => file.current?.click()}>
          <Upload className="size-4" /> {busy ? "Uploading…" : "Upload"}
        </Button>
      </div>
      <datalist id={listId}>
        {library.map((l) => (
          <option key={l} value={l} />
        ))}
      </datalist>
    </Field>
  );
}

function Active({ on, set }: { on: boolean; set: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-3 text-[13px] font-medium">
      <LiquidToggle checked={on} onChange={set} label="Live" name="is_active" /> {on ? "Live" : "Hidden"}
    </div>
  );
}

function Result({ s }: { s: MediaState }) {
  return (
    <>
      <FormError message={s?.error} />
      {s?.ok && s.message && (
        <p className="flex items-center gap-1 text-[13px] font-semibold text-ok" role="status">
          <Check className="size-4" /> {s.message}
        </p>
      )}
    </>
  );
}

export function VideoForm({ v, library, nextOrder }: { v?: VideoRow; library: string[]; nextOrder?: number }) {
  const [state, action, pending] = useActionState(saveVideoAction, undefined);
  const [url, setUrl] = useState(v?.video_url ?? "");
  const [poster, setPoster] = useState(v?.poster_url ?? "");
  const [on, setOn] = useState(v ? Boolean(v.is_active) : true);
  return (
    <form action={action} className="grid gap-3 lg:grid-cols-[280px_1fr]">
      {v && <input type="hidden" name="id" value={v.id} />}
      <div>
        <div className="aspect-video overflow-hidden rounded-xl bg-black">
          {url ? <video key={url} src={url} poster={poster || undefined} controls playsInline preload="metadata" className="size-full object-cover" /> : <span className="grid size-full place-items-center text-[12px] text-white/50">Preview appears here</span>}
        </div>
        <p className="mt-1 text-[12px] text-muted">Preview plays with sound when you press play.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Title" className="sm:col-span-2">
          <Input name="title" required defaultValue={v?.title} placeholder="Welcome to Sky Brand" />
        </Field>
        <Field label="One-line summary" className="sm:col-span-2">
          <Input name="summary" defaultValue={v?.summary ?? ""} />
        </Field>
        <AssetField name="video_url" label="Video file" value={url} onChange={setUrl} library={library.filter((l) => /\.(mp4|webm|mov)$/.test(l))} accept="video/mp4,video/webm,video/quicktime" listId={`vl-${v?.id ?? "new"}`} />
        <AssetField name="poster_url" label="Poster picture (optional)" value={poster} onChange={setPoster} library={library.filter((l) => /\.(jpe?g|png|webp)$/.test(l))} accept="image/jpeg,image/png,image/webp" listId={`pl-${v?.id ?? "new"}`} />
        <Field label="Captions / transcript (shown under the video)" className="sm:col-span-2">
          <Textarea name="transcript" defaultValue={v?.transcript ?? ""} className="min-h-28" />
        </Field>
        <Field label="Who sees it">
          <Select name="audience" defaultValue={v?.audience ?? "all"}>
            {AUDIENCES.map(([k, l]) => (
              <option key={k} value={k}>{l}</option>
            ))}
          </Select>
        </Field>
        <Field label="Order (lower plays first)">
          <Input name="sort_order" type="number" min={0} defaultValue={v?.sort_order ?? nextOrder ?? 10} />
        </Field>
        <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
          <Active on={on} set={setOn} />
          <Button type="submit" disabled={pending}>{pending ? "Saving…" : v ? "Save video" : "Add video"}</Button>
          <Result s={state} />
        </div>
      </div>
    </form>
  );
}

export function AdForm({ a, library, nextOrder }: { a?: AdRow; library: string[]; nextOrder?: number }) {
  const [state, action, pending] = useActionState(saveAdAction, undefined);
  const [kind, setKind] = useState<string>(a?.kind ?? "banner");
  const [img, setImg] = useState(a?.image_url ?? "");
  const [vid, setVid] = useState(a?.video_url ?? "");
  const [on, setOn] = useState(a ? Boolean(a.is_active) : true);
  const dt = (s: string | null) => (s ? s.slice(0, 16).replace(" ", "T") : "");
  return (
    <form action={action} className="grid gap-3 lg:grid-cols-[280px_1fr]">
      {a && <input type="hidden" name="id" value={a.id} />}
      <div>
        <div className="relative aspect-[16/7] overflow-hidden rounded-xl bg-black">
          {kind === "video" && vid ? <video key={vid} src={vid} poster={img || undefined} muted loop playsInline controls className="size-full object-cover" /> : img ? <img src={img} alt="" className="size-full object-cover" /> : <span className="grid size-full place-items-center text-[12px] text-white/50">Preview appears here</span>}
        </div>
        {a && <p className="mt-1.5 text-[12.5px] text-muted">{a.impressions.toLocaleString("en-IN")} views · {a.clicks.toLocaleString("en-IN")} clicks · {a.impressions ? ((a.clicks / a.impressions) * 100).toFixed(1) : "0.0"}% click rate</p>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Title" className="sm:col-span-2">
          <Input name="title" required defaultValue={a?.title} placeholder="Start with a kit: everything in one box" />
        </Field>
        <Field label="Type">
          <Select name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="banner">Banner (picture)</option>
            <option value="video">Video (plays muted)</option>
          </Select>
        </Field>
        <Field label="Button text">
          <Input name="cta" defaultValue={a?.cta ?? ""} placeholder="Open the shop" />
        </Field>
        <AssetField name="image_url" label={kind === "video" ? "Poster picture (optional)" : "Banner picture"} value={img} onChange={setImg} library={library.filter((l) => /\.(jpe?g|png|webp)$/.test(l))} accept="image/jpeg,image/png,image/webp,image/gif" listId={`ai-${a?.id ?? "new"}`} />
        {kind === "video" && <AssetField name="video_url" label="Video file" value={vid} onChange={setVid} library={library.filter((l) => /\.(mp4|webm|mov)$/.test(l))} accept="video/mp4,video/webm,video/quicktime" listId={`av-${a?.id ?? "new"}`} />}
        <Field label="Link (page on this site or https://)" className="sm:col-span-2">
          <Input name="link_url" defaultValue={a?.link_url ?? ""} placeholder="/network/shop" />
        </Field>
        <Field label="Who sees it">
          <Select name="audience" defaultValue={a?.audience ?? "all"}>
            {AUDIENCES.map(([k, l]) => (
              <option key={k} value={k}>{l}</option>
            ))}
          </Select>
        </Field>
        <Field label="Order (lower first)">
          <Input name="sort_order" type="number" min={0} defaultValue={a?.sort_order ?? nextOrder ?? 10} />
        </Field>
        <Field label="Starts (optional)">
          <Input name="starts_at" type="datetime-local" defaultValue={dt(a?.starts_at ?? null)} />
        </Field>
        <Field label="Ends (optional)">
          <Input name="ends_at" type="datetime-local" defaultValue={dt(a?.ends_at ?? null)} />
        </Field>
        <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
          <Active on={on} set={setOn} />
          <Button type="submit" disabled={pending}>{pending ? "Saving…" : a ? "Save ad" : "Create ad"}</Button>
          <Result s={state} />
        </div>
      </div>
    </form>
  );
}

/** Up / down / delete buttons shared by video and ad cards. */
export function RowTools({ table, id, first, last, label }: { table: "video" | "ad"; id: number; first: boolean; last: boolean; label: string }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-1">
      <button className="grid size-9 place-items-center rounded-full hover:bg-mist disabled:opacity-30" disabled={pending || first} onClick={() => start(async () => void (await moveMediaAction(table, id, "up")))} aria-label={`Move ${label} up`}>
        <ArrowUp className="size-4" />
      </button>
      <button className="grid size-9 place-items-center rounded-full hover:bg-mist disabled:opacity-30" disabled={pending || last} onClick={() => start(async () => void (await moveMediaAction(table, id, "down")))} aria-label={`Move ${label} down`}>
        <ArrowDown className="size-4" />
      </button>
      <button
        className="grid size-9 place-items-center rounded-full text-sale hover:bg-sale/10"
        disabled={pending}
        onClick={() => confirm(`Delete "${label}"? This can't be undone.`) && start(async () => void (await deleteMediaAction(table, id)))}
        aria-label={`Delete ${label}`}
      >
        <Trash2 className="size-4" />
      </button>
    </div>
  );
}

export { AddPanel, Badge };

import { decideRequestAction } from "../adminActions";
import type { MemberRequestRow } from "../queries";

/** Staff queue for members' transfer / delete requests. Approving a delete schedules the clean-up 15 days out; nothing is removed here. */
export function RequestRow({ r }: { r: MemberRequestRow }) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const decide = (d: "approved" | "rejected") => start(async () => setMsg((await decideRequestAction(r.id, d, note))?.message ?? "Done"));
  return (
    <article className="rounded-2xl border border-line bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[14px] font-semibold">
          {r.name} <span className="font-mono text-[12px] text-faint">{r.code}</span> · {r.kind === "delete" ? "wants to delete the account" : `wants to transfer it to ${r.new_owner_email}`}
        </p>
        <Badge tone={r.status === "pending" ? "gold" : r.status === "approved" ? "ok" : "muted"}>{r.status}</Badge>
      </div>
      {r.note && <p className="mt-1 text-[13px] text-muted">&ldquo;{r.note}&rdquo;</p>}
      {r.purge_after && <p className="mt-1 text-[12.5px] text-muted">Data kept until {r.purge_after.slice(0, 10)}, then cleared by staff.</p>}
      {r.status === "pending" ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Input className="max-w-xs" placeholder="Note to the member (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
          <Button size="sm" disabled={pending} onClick={() => decide("approved")}>Approve</Button>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => decide("rejected")}>Reject</Button>
          {msg && <span className="text-[13px] font-semibold text-ok">{msg}</span>}
        </div>
      ) : (
        r.staff_note && <p className="mt-1 text-[12.5px] text-muted">Staff note: {r.staff_note}</p>
      )}
    </article>
  );
}
