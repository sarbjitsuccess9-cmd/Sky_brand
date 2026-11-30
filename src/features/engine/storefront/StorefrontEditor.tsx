"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Check, ExternalLink, GripVertical, ImagePlus, Lock } from "lucide-react";
import { Field, FormError, Input, Textarea } from "@/components/ui/Form";
import { Tabs } from "@/components/ui/Interactive";
import { Badge } from "@/components/ui/Bits";
import { cn } from "@/lib/utils";
import { saveStorefrontAction } from "./actions";
import { CopyButton, SubmitButton, useActionToast } from "../shared/client";
import { Switch } from "../products/ProductForm";
import type { StorefrontSection, StorefrontSettings } from "@/features/storefront/types";
import type { Template, TemplateConfig } from "./queries";

const SECTION_LABEL: Record<StorefrontSection["type"], { label: string; hint: string }> = {
  hero: { label: "Hero banner", hint: "Big image, headline and button" },
  products: { label: "Product grid", hint: "Your live products" },
  categories: { label: "Categories", hint: "Browse by collection" },
  story: { label: "Our story", hint: "Your brand description" },
  gallery: { label: "Gallery", hint: "Photos of your products in use" },
  testimonials: { label: "Reviews", hint: "What customers say" },
  banner: { label: "Promo banner", hint: "Offer or announcement strip" },
  faq: { label: "FAQ", hint: "Shipping, returns, care" },
  contact: { label: "Contact", hint: "Phone, WhatsApp, address" },
  newsletter: { label: "Newsletter", hint: "Collect emails" },
};

const HERO_PRESETS = [
  "/media/hero/hero-shopping.jpg",
  "/media/banners/banner-product-pedestal.jpg",
  "/media/banners/banner-wellness.jpg",
  "/media/banners/banner-workspace-glow.jpg",
  "/media/hero/hero-city-night.jpg",
  "/media/banners/banner-private-label.jpg",
  "/media/hero/hero-warehouse.jpg",
  "/media/banners/banner-studio-portrait.jpg",
];

type Tab = "design" | "content" | "sections" | "contact";

export function StorefrontEditor({
  initial,
  templates,
  configs,
  subdomain,
  title,
  published,
  origin,
}: {
  initial: StorefrontSettings;
  templates: Template[];
  configs: Record<string, TemplateConfig>;
  subdomain: string;
  title: string;
  published: boolean;
  origin: string;
}) {
  const [s, setS] = useState<StorefrontSettings>(initial);
  const [tab, setTab] = useState<Tab>("design");
  const [sub, setSub] = useState(subdomain);
  const [live, setLive] = useState(published);
  const [heroPreview, setHeroPreview] = useState<string | null>(null);
  const heroInput = useRef<HTMLInputElement>(null);
  const [state, action] = useActionState(saveStorefrontAction, undefined);
  useActionToast(state);
  useEffect(() => () => void (heroPreview && URL.revokeObjectURL(heroPreview)), [heroPreview]);

  const set = <K extends keyof StorefrontSettings>(k: K, v: StorefrontSettings[K]) => setS((x) => ({ ...x, [k]: v }));
  const cfg = configs[s.template] ?? Object.values(configs)[0]!;
  const accent = s.accent || cfg.accent;
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const from = s.sections.findIndex((x) => x.id === active.id);
    const to = s.sections.findIndex((x) => x.id === over.id);
    set("sections", arrayMove(s.sections, from, to));
  };
  const url = `${origin}/store/${sub}`;

  return (
    <form action={action} className="grid gap-5 xl:grid-cols-[1fr_440px]">
      <input type="hidden" name="settings" value={JSON.stringify(s)} />
      <input type="hidden" name="is_published" value={live ? "1" : "0"} />
      <input type="hidden" name="title" value={title} />
      <input
        ref={heroInput}
        type="file"
        name="hero_upload"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          setHeroPreview(f ? URL.createObjectURL(f) : null);
        }}
      />

      <div className="min-w-0 space-y-5">
        <FormError message={state?.error} />
        <div className="rounded-2xl border border-line bg-white p-4">
          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            tabs={[
              { value: "design", label: "Design" },
              { value: "content", label: "Hero & text" },
              { value: "sections", label: "Sections" },
              { value: "contact", label: "Contact & address" },
            ]}
          />
        </div>

        {tab === "design" && (
          <section className="rounded-2xl border border-line bg-white p-5">
            <h2 className="font-display text-[16px] font-bold">Choose a design</h2>
            <p className="text-[13px] text-muted">Switch any time — your products and text stay the same.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
              {templates.map((t) => {
                const c = configs[t.slug]!;
                const on = s.template === t.slug;
                return (
                  <button
                    key={t.slug}
                    type="button"
                    onClick={() => set("template", t.slug)}
                    className={cn("group overflow-hidden rounded-2xl border-2 text-left transition hover:-translate-y-0.5 hover:shadow-card", on ? "border-brand shadow-glow" : "border-line")}
                    aria-pressed={on}
                  >
                    <div className="relative h-32 overflow-hidden" style={{ background: c.bg }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {t.preview_image && <img src={t.preview_image} alt="" className="absolute inset-0 size-full object-cover opacity-70 transition duration-700 group-hover:scale-105" />}
                      <div className="absolute inset-x-3 bottom-3 rounded-xl p-2.5 shadow" style={{ background: c.bg, color: c.ink }}>
                        <div className="h-1.5 w-16 rounded-full" style={{ background: c.ink, opacity: 0.85 }} />
                        <div className="mt-1.5 h-1.5 w-24 rounded-full" style={{ background: c.ink, opacity: 0.3 }} />
                        <div className="mt-2 h-4 w-14 rounded-full" style={{ background: c.accent }} />
                      </div>
                      {on && (
                        <span className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-brand text-white">
                          <Check className="size-4" />
                        </span>
                      )}
                    </div>
                    <div className="p-3">
                      <p className="flex items-center gap-2 text-[14px] font-semibold">
                        {t.name} {t.is_premium ? <Badge tone="gold">Premium</Badge> : null}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-[12px] text-muted">{t.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field label="Accent colour" hint="Buttons, links and highlights.">
                <div className="flex items-center gap-3">
                  <input type="color" value={accent} onChange={(e) => set("accent", e.target.value)} className="h-11 w-14 cursor-pointer rounded-xl border border-line bg-white p-1" aria-label="Accent colour" />
                  <Input value={accent} onChange={(e) => set("accent", e.target.value)} className="font-mono" aria-label="Accent hex" />
                  {s.accent && (
                    <button type="button" onClick={() => set("accent", undefined)} className="text-[12px] font-semibold text-muted hover:text-ink">
                      Reset
                    </button>
                  )}
                </div>
              </Field>
              <Field label="Announcement bar" hint="Thin strip above your header. Leave empty to hide.">
                <Input value={s.announcement ?? ""} onChange={(e) => set("announcement", e.target.value)} placeholder="Free delivery across India · 7-day returns" />
              </Field>
            </div>
          </section>
        )}

        {tab === "content" && (
          <section className="space-y-4 rounded-2xl border border-line bg-white p-5">
            <h2 className="font-display text-[16px] font-bold">Hero & text</h2>
            <Field label="Small line above the headline" hint="Shown in italics — make it feel personal.">
              <Input value={s.tagline} onChange={(e) => set("tagline", e.target.value)} placeholder="a quieter kind of light." />
            </Field>
            <Field label="Headline">
              <Input value={s.headline} onChange={(e) => set("headline", e.target.value)} placeholder="Hand-turned lamps for calm homes." />
            </Field>
            <Field label="Intro paragraph">
              <Textarea value={s.intro} onChange={(e) => set("intro", e.target.value)} rows={4} />
            </Field>
            <div>
              <p className="mb-1.5 text-[13px] font-medium">Hero image</p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                <button type="button" onClick={() => heroInput.current?.click()} className="grid aspect-[4/3] place-items-center rounded-xl border border-dashed border-line bg-mist text-[12px] font-semibold text-muted hover:border-brand hover:text-brand">
                  <span className="flex flex-col items-center gap-1">
                    <ImagePlus className="size-5" /> Upload
                  </span>
                </button>
                {HERO_PRESETS.map((src) => {
                  const on = !heroPreview && s.heroImage === src;
                  return (
                    <button
                      key={src}
                      type="button"
                      onClick={() => {
                        set("heroImage", src);
                        setHeroPreview(null);
                        if (heroInput.current) heroInput.current.value = "";
                      }}
                      className={cn("relative aspect-[4/3] overflow-hidden rounded-xl ring-2 transition", on ? "ring-brand" : "ring-transparent hover:ring-line")}
                      aria-label="Use this hero image"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt="" className="size-full object-cover" />
                      {on && <Check className="absolute right-1.5 top-1.5 size-5 rounded-full bg-brand p-0.5 text-white" />}
                    </button>
                  );
                })}
              </div>
              {heroPreview && <p className="mt-2 text-[12px] text-brand">New image selected — it uploads when you save.</p>}
            </div>
          </section>
        )}

        {tab === "sections" && (
          <section className="rounded-2xl border border-line bg-white p-5">
            <h2 className="font-display text-[16px] font-bold">Sections</h2>
            <p className="text-[13px] text-muted">Drag to reorder. Switch off what you don&apos;t need. Rename headings to sound like you.</p>
            <DndContext id="storefront-sections" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={s.sections.map((x) => x.id)} strategy={verticalListSortingStrategy}>
                <ul className="mt-4 space-y-2" aria-label="Storefront sections">
                  {s.sections.map((sec) => (
                    <SortableSection
                      key={sec.id}
                      sec={sec}
                      onToggle={() => set("sections", s.sections.map((x) => (x.id === sec.id ? { ...x, enabled: !x.enabled } : x)))}
                      onTitle={(v) => set("sections", s.sections.map((x) => (x.id === sec.id ? { ...x, title: v } : x)))}
                    />
                  ))}
                </ul>
              </SortableContext>
            </DndContext>
          </section>
        )}

        {tab === "contact" && (
          <section className="space-y-4 rounded-2xl border border-line bg-white p-5">
            <h2 className="font-display text-[16px] font-bold">Contact & address</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {(
                [
                  ["phone", "Phone", "+91 98xxx xxxxx"],
                  ["whatsapp", "WhatsApp", "+91 98xxx xxxxx"],
                  ["email", "Email", "hello@yourbrand.in"],
                  ["instagram", "Instagram", "@yourbrand"],
                ] as const
              ).map(([k, label, ph]) => (
                <Field key={k} label={label}>
                  <Input value={s.contact[k] ?? ""} onChange={(e) => set("contact", { ...s.contact, [k]: e.target.value })} placeholder={ph} />
                </Field>
              ))}
              <Field label="Address" className="sm:col-span-2">
                <Input value={s.contact.address ?? ""} onChange={(e) => set("contact", { ...s.contact, address: e.target.value })} />
              </Field>
            </div>
            <Field label="Store address on Sky" hint="Letters, numbers and dashes. Changing it breaks old links.">
              <div className="flex h-11 items-center overflow-hidden rounded-xl border border-line focus-within:border-brand">
                <span className="flex h-full items-center bg-mist px-3 text-[13px] text-muted">{origin.replace(/^https?:\/\//, "")}/store/</span>
                <input name="subdomain" value={sub} onChange={(e) => setSub(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} className="h-full flex-1 px-3 text-[15px] outline-none" aria-label="Store address" />
              </div>
            </Field>
          </section>
        )}
        {tab !== "contact" && <input type="hidden" name="subdomain" value={sub} />}
      </div>

      {/* Preview + publish */}
      <div className="space-y-4 xl:sticky xl:top-24 xl:self-start">
        <div className="overflow-hidden rounded-3xl border border-line bg-white shadow-card">
          <div className="flex items-center gap-1.5 border-b border-line bg-mist px-4 py-2.5">
            <span className="size-2.5 rounded-full bg-sale/70" />
            <span className="size-2.5 rounded-full bg-gold/80" />
            <span className="size-2.5 rounded-full bg-ok/70" />
            <span className="ml-2 truncate font-mono text-[11px] text-muted">/store/{sub}</span>
          </div>
          <div style={{ background: cfg.bg, color: cfg.ink }} className={cn(cfg.font === "serif" && "font-serif")}>
            {s.announcement && (
              <div className="px-4 py-1.5 text-center text-[10px] font-semibold" style={{ background: accent, color: "#fff" }}>
                {s.announcement}
              </div>
            )}
            <div className="flex items-center justify-between px-4 py-3 text-[11px]">
              <span className="font-display text-[13px] font-bold">{title}</span>
              <span className="flex gap-3 opacity-60">
                <span>Shop</span>
                <span>About</span>
                <span>Cart</span>
              </span>
            </div>
            <div className="relative h-56 overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={heroPreview ?? s.heroImage} alt="" className="absolute inset-0 size-full object-cover" />
              <div className="absolute inset-0" style={{ background: `linear-gradient(90deg, ${cfg.bg}f2 0%, ${cfg.bg}aa 45%, transparent 100%)` }} />
              <div className="relative flex h-full max-w-[75%] flex-col justify-center gap-1.5 px-5">
                {s.tagline && <p className="font-serif text-[13px] italic" style={{ color: accent }}>{s.tagline}</p>}
                <p className="font-display text-[20px] font-bold leading-tight">{s.headline || "Your headline"}</p>
                <p className="line-clamp-2 text-[11px] opacity-70">{s.intro}</p>
                <span className="mt-1 inline-flex w-fit rounded-full px-3 py-1.5 text-[10px] font-semibold text-white" style={{ background: accent }}>
                  Shop now
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 px-4 py-3">
              {s.sections.filter((x) => x.enabled && x.type !== "hero").map((x) => (
                <span key={x.id} className="rounded-full px-2 py-0.5 text-[10px] font-medium" style={{ background: cfg.soft, color: cfg.ink }}>
                  {x.title || SECTION_LABEL[x.type].label}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-white p-4">
          <button type="button" onClick={() => setLive((l) => !l)} className="flex w-full items-center justify-between gap-3 text-left">
            <span>
              <span className="block text-[14px] font-semibold">{live ? "Published" : "Draft — hidden from customers"}</span>
              <span className="text-[12px] text-muted">{live ? "Anyone with the link can shop." : "Only you can preview it."}</span>
            </span>
            <Switch on={live} />
          </button>
          <div className="mt-4 flex flex-wrap gap-2">
            <CopyButton text={url} />
            <a href={`/store/${subdomain}`} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-[13px] font-semibold hover:border-ink">
              <ExternalLink className="size-3.5" /> Open store
            </a>
          </div>
        </div>
        <SubmitButton size="lg" className="w-full" arrow>
          Save storefront
        </SubmitButton>
      </div>
    </form>
  );
}

function SortableSection({ sec, onToggle, onTitle }: { sec: StorefrontSection; onToggle: () => void; onTitle: (v: string) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: sec.id });
  const meta = SECTION_LABEL[sec.type];
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("flex items-center gap-3 rounded-2xl border bg-white p-3 transition", isDragging ? "z-10 border-brand shadow-lift" : "border-line", !sec.enabled && "opacity-60")}
      data-section={sec.id}
    >
      <button type="button" {...attributes} {...listeners} className="grid size-9 shrink-0 cursor-grab touch-none place-items-center rounded-xl text-faint hover:bg-mist hover:text-ink active:cursor-grabbing" aria-label={`Drag ${meta.label}`}>
        <GripVertical className="size-4" />
      </button>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[13.5px] font-semibold">
          {meta.label} {sec.type === "hero" && <Lock className="size-3 text-faint" />}
        </p>
        {sec.type === "hero" ? (
          <p className="text-[12px] text-faint">{meta.hint}</p>
        ) : (
          <input value={sec.title ?? ""} onChange={(e) => onTitle(e.target.value)} placeholder={meta.hint} className="w-full bg-transparent text-[12px] text-muted outline-none placeholder:text-faint focus:text-ink" aria-label={`${meta.label} heading`} />
        )}
      </div>
      <button type="button" onClick={onToggle} aria-label={`${sec.enabled ? "Hide" : "Show"} ${meta.label}`}>
        <Switch on={sec.enabled} />
      </button>
    </li>
  );
}
