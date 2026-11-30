"use client";

import { useRef, useState } from "react";
import { motion } from "motion/react";
import { Check, ImagePlus, Loader2, RefreshCw, Upload } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { cn } from "@/lib/utils";
import { uploadAssetAction } from "../actions";

/** Title block at the top of each step: eyebrow, headline with italic accent, helper line, picture. */
export function StepHeader({
  step,
  of = 7,
  label,
  title,
  accent,
  subtitle,
  image,
}: {
  step: number;
  of?: number;
  label: string;
  title: string;
  accent?: string;
  subtitle: string;
  image?: string;
}) {
  return (
    <div className="mb-7 flex items-start gap-5">
      <div className="min-w-0 flex-1">
        <p className="eyebrow text-brand">
          Step {step} of {of} · {label}
        </p>
        <h1 className="mt-2 font-display text-[30px] font-bold leading-[1.04] tracking-[-0.035em] text-ink sm:text-[40px]">
          {title} {accent && <span className="font-serif font-normal italic tracking-normal text-brand">{accent}</span>}
        </h1>
        <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-muted">{subtitle}</p>
      </div>
      {image && (
        <motion.div
          initial={{ opacity: 0, rotate: 6, scale: 0.9 }}
          animate={{ opacity: 1, rotate: 3, scale: 1 }}
          transition={{ type: "spring", stiffness: 200, damping: 18 }}
          className="relative hidden size-28 shrink-0 overflow-hidden rounded-3xl border-4 border-white shadow-lift sm:block"
        >
          <Img src={image} alt="" className="size-full" loading="eager" />
        </motion.div>
      )}
    </div>
  );
}

/** Big selectable card with a picture. */
export function ChoiceCard({
  selected,
  onClick,
  image,
  title,
  body,
  badge,
  className,
  compact,
}: {
  selected: boolean;
  onClick: () => void;
  image?: string;
  title: string;
  body?: string;
  badge?: string;
  className?: string;
  compact?: boolean;
}) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.98 }}
      aria-pressed={selected}
      className={cn(
        "group relative flex w-full flex-col overflow-hidden rounded-2xl border bg-white text-left transition-shadow",
        selected ? "border-brand shadow-glow ring-2 ring-brand" : "border-line hover:border-ink/20 hover:shadow-lift",
        className,
      )}
    >
      {image && (
        <div className={cn("relative w-full overflow-hidden bg-mist", compact ? "aspect-[16/10]" : "aspect-[4/3]")}>
          <Img src={image} alt="" className="size-full transition-transform duration-700 group-hover:scale-110" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink/50 via-transparent to-transparent" />
          {badge && <span className="absolute left-2.5 top-2.5 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-ink backdrop-blur">{badge}</span>}
        </div>
      )}
      <div className={cn("flex-1", compact ? "p-3" : "p-4")}>
        <p className={cn("font-semibold leading-snug text-ink", compact ? "text-[13px]" : "text-[15px]")}>{title}</p>
        {body && <p className={cn("mt-1 leading-snug text-muted", compact ? "line-clamp-2 text-[12px]" : "text-[13px]")}>{body}</p>}
      </div>
      <span
        className={cn(
          "absolute right-2.5 top-2.5 grid size-7 place-items-center rounded-full border-2 transition-all",
          selected ? "scale-100 border-brand bg-brand text-white" : "scale-90 border-white/80 bg-white/30 text-transparent backdrop-blur",
        )}
      >
        <Check className="size-4" strokeWidth={3} />
      </span>
    </motion.button>
  );
}

/** Drop zone that uploads immediately and shows the picture. */
export function UploadDrop({
  kind,
  value,
  onChange,
  label,
  hint,
  accept = "image/*",
  className,
  square,
}: {
  kind: "logo" | "product" | "doc";
  value: string | null;
  onChange: (url: string | null) => void;
  label: string;
  hint?: string;
  accept?: string;
  className?: string;
  square?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);

  async function upload(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBusy(true);
    const fd = new FormData();
    fd.set("kind", kind);
    fd.set("file", file);
    const res = await uploadAssetAction(fd);
    setBusy(false);
    if (res.ok) onChange(res.url);
    else setError(res.error);
  }

  const isPdf = value?.endsWith(".pdf");
  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          void upload(e.dataTransfer.files?.[0]);
        }}
        className={cn(
          "group relative flex w-full items-center gap-4 overflow-hidden rounded-2xl border-2 border-dashed p-4 text-left transition",
          drag ? "border-brand bg-brand-50" : value ? "border-transparent bg-mist" : "border-line bg-white hover:border-brand hover:bg-brand-50/40",
        )}
      >
        <span className={cn("relative grid shrink-0 place-items-center overflow-hidden rounded-xl bg-white shadow-card", square ? "size-24" : "size-16")}>
          {busy ? (
            <Loader2 className="size-6 animate-spin text-brand" />
          ) : value && !isPdf ? (
            <Img src={value} alt="" className="size-full" />
          ) : value ? (
            <span className="font-mono text-xs font-bold text-brand">PDF</span>
          ) : (
            <ImagePlus className="size-6 text-brand transition group-hover:scale-110" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-ink">{value ? "Looks great" : label}</span>
          <span className="block text-[13px] text-muted">{value ? "Tap to replace" : (hint ?? "Drag a file here or tap to choose · up to 10 MB")}</span>
        </span>
        <span className="hidden items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-[12px] font-semibold text-white sm:flex">
          {value ? <RefreshCw className="size-3.5" /> : <Upload className="size-3.5" />} {value ? "Replace" : "Upload"}
        </span>
      </button>
      <input ref={input} type="file" accept={accept} className="hidden" onChange={(e) => void upload(e.target.files?.[0])} />
      {error && <p className="mt-2 text-[13px] text-sale">{error}</p>}
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  big,
  autoFocus,
  prefix,
  inputMode,
  maxLength,
  id,
  autoComplete,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  big?: boolean;
  autoFocus?: boolean;
  prefix?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  maxLength?: number;
  id: string;
  autoComplete?: string;
}) {
  return (
    <label htmlFor={id} className="block">
      {label && <span className="mb-1.5 block text-[13px] font-semibold text-ink">{label}</span>}
      <span
        className={cn(
          "flex items-center rounded-2xl border border-line bg-white transition focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10",
          big ? "h-16 px-5" : "h-12 px-4",
        )}
      >
        {prefix && <span className="mr-2 font-semibold text-muted">{prefix}</span>}
        <input
          id={id}
          type={type}
          value={value}
          autoFocus={autoFocus}
          inputMode={inputMode}
          maxLength={maxLength}
          autoComplete={autoComplete}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={cn("h-full w-full bg-transparent text-ink outline-none placeholder:text-faint", big ? "font-display text-2xl font-semibold tracking-tight" : "text-[15px]")}
        />
      </span>
    </label>
  );
}
