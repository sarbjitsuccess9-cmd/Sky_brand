"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { cn } from "@/lib/utils";

/** File input with instant preview. Submits as a normal <input type="file" name=...>. */
export function ImagePicker({
  name,
  current,
  label,
  hint,
  aspect = "aspect-square",
  className,
  rounded = "rounded-2xl",
}: {
  name: string;
  current?: string | null;
  label: string;
  hint?: string;
  aspect?: string;
  className?: string;
  rounded?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  const src = preview ?? current ?? null;
  return (
    <div className={className}>
      <p className="mb-1.5 text-[13px] font-medium">{label}</p>
      <button
        type="button"
        onClick={() => ref.current?.click()}
        className={cn("group relative grid w-full place-items-center overflow-hidden border border-dashed border-line bg-mist transition hover:border-brand", aspect, rounded)}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src ? <img src={src} alt="" className="absolute inset-0 size-full object-cover" /> : null}
        <span className={cn("relative flex flex-col items-center gap-1 rounded-xl px-3 py-2 text-[12px] font-semibold transition", src ? "bg-ink/70 text-white opacity-0 group-hover:opacity-100" : "text-muted")}>
          <ImagePlus className="size-5" />
          {src ? "Change" : "Upload"}
        </span>
      </button>
      {preview && (
        <button
          type="button"
          onClick={() => {
            setPreview(null);
            if (ref.current) ref.current.value = "";
          }}
          className="mt-1.5 inline-flex items-center gap-1 text-[12px] text-muted hover:text-sale"
        >
          <X className="size-3" /> Undo
        </button>
      )}
      {hint && !preview && <p className="mt-1.5 text-[12px] text-faint">{hint}</p>}
      <input
        ref={ref}
        type="file"
        name={name}
        accept="image/png,image/jpeg,image/webp,image/svg+xml,image/heic"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          setPreview(f ? URL.createObjectURL(f) : null);
        }}
      />
    </div>
  );
}
