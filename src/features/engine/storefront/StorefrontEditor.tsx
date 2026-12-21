"use client";

import { useActionState, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Check, ExternalLink, GripVertical, ImagePlus, Laptop, Lock, RotateCcw, Smartphone, Tablet } from "lucide-react";
import { Field, FormError, Input, Textarea } from "@/components/ui/Form";
import { Badge } from "@/components/ui/Bits";
import { LiquidSlider, LiquidToggle } from "@/components/ui/LiquidGlass";
import { cn } from "@/lib/utils";
import { saveStorefrontAction } from "./actions";
import { CopyButton, SubmitButton, useActionToast } from "../shared/client";
import { parseTemplateConfig, type TemplateConfig } from "@/features/storefront/theme";
import { FONT_PAIRINGS, fontStack, googleFontsHref, type FontCategory } from "@/features/storefront/fonts";
import {
  BUTTON_STYLES,
  CONTACT_STYLES,
  DENSITIES,
  FAQ_STYLES,
  HEADER_STYLES,
  HERO_STYLES,
  IMAGE_RATIOS,
  LABELS,
  PALETTES,
  PRODUCT_LAYOUTS,
  RADII,
  STORY_STYLES,
  TESTIMONIAL_STYLES,
  type ThemeTokens,
} from "@/features/storefront/tokens";
import { TemplateThumb } from "@/features/storefront/components/TemplateThumb";
import type { StorefrontSection, StorefrontSettings } from "@/features/storefront/types";
import type { Template } from "./queries";

const SECTION_LABEL: Record<StorefrontSection["type"], { label: string; hint: string }> = {
  hero: { label: "Hero banner", hint: "Big image, headline and button" },
  products: { label: "Products", hint: "Your live products" },
  categories: { label: "Categories", hint: "Browse by collection" },
  story: { label: "Our story", hint: "Your brand description" },
  gallery: { label: "Gallery", hint: "Photos of your products in use" },
  testimonials: { label: "Reviews", hint: "What customers say" },
  banner: { label: "Promo banner", hint: "Offer or announcement strip" },
  faq: { label: "FAQ", hint: "Shipping, returns, care" },
  contact: { label: "Contact", hint: "Phone, WhatsApp, address" },
  newsletter: { label: "Newsletter", hint: "Collect emails" },
  offers: { label: "Routes, rooms & services", hint: "Added automatically when you list bookable offers" },
};

const HERO_PRESETS = [
  "/media/hero/hero-shopping.jpg",
  "/media/banners/banner-product-pedestal.jpg",
  "/media/banners/banner-wellness.jpg",
  "/media/banners/banner-workspace-glow.jpg",
  "/media/hero/hero-city-night.jpg",
  "/media/banners/banner-private-label.jpg",
  "/media/products/p-perfume.jpg",
  "/media/banners/banner-studio-portrait.jpg",
  "/media/products/p-armchair.jpg",
];

const PREMIUM = new Set(["mono", "editorial", "luxe", "swiss", "pastel", "brutal", "nordic", "gallery", "kraft", "neon"]);
const DEVICES = { desktop: { w: 1280, icon: Laptop, label: "Desktop" }, tablet: { w: 820, icon: Tablet, label: "Tablet" }, mobile: { w: 390, icon: Smartphone, label: "Phone" } } as const;
type Device = keyof typeof DEVICES;
type Tab = "designs" | "style" | "fonts" | "text" | "sections" | "contact";
type FontRow = { family: string; category: FontCategory; weights: string };

export function StorefrontEditor({
  initial,
  initialTokens,
  templates,
  fonts,
  subdomain,
  title,
  published,
  origin,
}: {
  initial: StorefrontSettings;
  initialTokens: ThemeTokens;
  templates: Template[];
  fonts: FontRow[];
  subdomain: string;
  title: string;
  published: boolean;
  origin: string;
}) {
  const [s, setS] = useState<StorefrontSettings>(initial);
  const [tokens, setTokens] = useState<ThemeTokens>(() => ({ ...(initial.accent ? { accent: initial.accent } : {}), ...initialTokens }));
  const [tab, setTab] = useState<Tab>("designs");
  const [sub, setSub] = useState(subdomain);
  const [live, setLive] = useState(published);
  const [device, setDevice] = useState<Device>("desktop");
  const [heroPreview, setHeroPreview] = useState<string | null>(null);
  const heroInput = useRef<HTMLInputElement>(null);
  const [state, action] = useActionState(saveStorefrontAction, undefined);
  useActionToast(state);
  useEffect(() => () => void (heroPreview && URL.revokeObjectURL(heroPreview)), [heroPreview]);

  const configs = useMemo(() => Object.fromEntries(templates.map((t) => [t.slug, parseTemplateConfig(t.config, t.slug)])), [templates]);
  const base: TemplateConfig = configs[s.template] ?? Object.values(configs)[0]!;
  const eff: TemplateConfig = { ...base, ...tokens } as TemplateConfig;
  const set = <K extends keyof StorefrontSettings>(k: K, v: StorefrontSettings[K]) => setS((x) => ({ ...x, [k]: v }));
  const setTok = <K extends keyof ThemeTokens>(k: K, v: ThemeTokens[K]) => setTokens((x) => ({ ...x, [k]: v }));
  const pickTemplate = (slug: string) => {
    setS((x) => ({ ...x, template: slug, accent: undefined }));
    setTokens({}); // a new design starts from its own defaults; content stays
  };

  // ── live preview (iframe at real breakpoints, fed by postMessage) ──
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [boxSize, setBoxSize] = useState({ w: 800, h: 640 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBoxSize({ w: e!.contentRect.width, h: e!.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const post = useCallback(() => {
    frame.current?.contentWindow?.postMessage({ type: "sky-preview", settings: { ...s, accent: undefined }, tokens, heroOverride: heroPreview }, window.location.origin);
  }, [s, tokens, heroPreview]);
  useEffect(() => {
    post();
    const onReady = (e: MessageEvent) => e.origin === window.location.origin && (e.data as { type?: string })?.type === "sky-preview-ready" && post();
    window.addEventListener("message", onReady);
    return () => window.removeEventListener("message", onReady);
  }, [post]);
  const devW = DEVICES[device].w;
  const scale = Math.min(1, boxSize.w / devW);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    set("sections", arrayMove(s.sections, s.sections.findIndex((x) => x.id === active.id), s.sections.findIndex((x) => x.id === over.id)));
  };
  const url = `${origin}/store/${sub}`;
  const editorFonts = useMemo(() => googleFontsHref([...fonts.map((f) => f.family)], true), [fonts]);
  const [fontCat, setFontCat] = useState<"all" | FontCategory>("all");
  const shownFonts = fonts.filter((f) => fontCat === "all" || f.category === fontCat);
  const customised = Object.keys(tokens).length > 0;

  return (
    <form action={action} className="grid gap-5 xl:grid-cols-[minmax(360px,420px)_1fr]">
      {editorFonts && <link rel="stylesheet" href={editorFonts} precedence="default" />}
      <input type="hidden" name="settings" value={JSON.stringify({ ...s, accent: undefined })} />
      <input type="hidden" name="tokens" value={JSON.stringify(tokens)} />
      <input type="hidden" name="is_published" value={live ? "1" : "0"} />
      <input type="hidden" name="title" value={title} />
      {tab !== "contact" && <input type="hidden" name="subdomain" value={sub} />}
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

      {/* ── Controls ── */}
      <div className="min-w-0 space-y-4">
        <FormError message={state?.error} />
        <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-2xl border border-line bg-white p-1.5">
          {(
            [
              ["designs", "Designs"],
              ["style", "Style"],
              ["fonts", "Fonts"],
              ["text", "Text & hero"],
              ["sections", "Sections"],
              ["contact", "Contact"],
            ] as [Tab, string][]
          ).map(([v, l]) => (
            <button key={v} type="button" onClick={() => setTab(v)} className={cn("shrink-0 rounded-xl px-3.5 py-2 text-[13px] font-semibold transition", tab === v ? "bg-ink text-white" : "text-muted hover:bg-mist hover:text-ink")}>
              {l}
            </button>
          ))}
        </div>

        {tab === "designs" && (
          <section className="space-y-5 rounded-2xl border border-line bg-white p-4">
            {[
              ["Premium minimal collection", templates.filter((t) => PREMIUM.has(t.slug))],
              ["Classic & industry designs", templates.filter((t) => !PREMIUM.has(t.slug))],
            ].map(([label, list]) =>
              (list as Template[]).length ? (
                <div key={label as string}>
                  <h2 className="font-display text-[15px] font-bold">{label as string}</h2>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    {(list as Template[]).map((t) => {
                      const on = s.template === t.slug;
                      return (
                        <button key={t.slug} type="button" onClick={() => pickTemplate(t.slug)} aria-pressed={on} className={cn("group relative overflow-hidden rounded-2xl border-2 text-left transition hover:-translate-y-0.5 hover:shadow-card", on ? "border-brand shadow-glow" : "border-line")}>
                          <TemplateThumb c={configs[t.slug]!} image={t.preview_image} name={t.name} />
                          <div className="border-t border-line p-2.5">
                            <p className="flex items-center gap-1.5 text-[13px] font-semibold">
                              {t.name} {t.is_premium ? <Badge tone="gold">Premium</Badge> : null}
                            </p>
                            <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-muted">{t.description}</p>
                          </div>
                          {on && (
                            <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-brand text-white">
                              <Check className="size-3.5" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null,
            )}
          </section>
        )}

        {tab === "style" && (
          <section className="space-y-5 rounded-2xl border border-line bg-white p-4">
            <Group title="Colour palette">
              <div className="grid grid-cols-4 gap-2">
                {PALETTES.map((p) => {
                  const on = tokens.bg === p.bg && tokens.accent === p.accent;
                  return (
                    <button key={p.id} type="button" onClick={() => setTokens((x) => ({ ...x, bg: p.bg, ink: p.ink, accent: p.accent, soft: p.soft }))} className={cn("overflow-hidden rounded-xl border-2 text-left transition hover:-translate-y-0.5", on ? "border-brand" : "border-line")} title={p.name}>
                      <span className="flex h-9" style={{ background: p.bg }}>
                        <span className="m-auto size-4 rounded-full" style={{ background: p.accent, boxShadow: `0 0 0 2px ${p.bg}, 0 0 0 3px ${p.ink}` }} />
                      </span>
                      <span className="block truncate px-1.5 py-1 text-[10.5px] font-medium">{p.name}</span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {(
                  [
                    ["bg", "Background"],
                    ["ink", "Text"],
                    ["accent", "Accent"],
                    ["soft", "Panels"],
                  ] as const
                ).map(([k, l]) => (
                  <label key={k} className="flex items-center gap-2 rounded-xl border border-line p-1.5 text-[12.5px]">
                    <input type="color" value={(eff[k] as string) ?? "#000000"} onChange={(e) => setTok(k, e.target.value)} className="h-8 w-9 cursor-pointer rounded-lg border-0 bg-transparent" aria-label={l} />
                    <span className="min-w-0">
                      <span className="block font-medium">{l}</span>
                      <span className="font-mono text-[10.5px] text-muted">{eff[k] as string}</span>
                    </span>
                  </label>
                ))}
              </div>
            </Group>

            <Group title="Layout">
              <Choice label="Header" value={eff.header ?? "classic"} options={HEADER_STYLES} labels={LABELS.header} onChange={(v) => setTok("header", v)} />
              <Choice label="Hero" value={(HERO_STYLES as readonly string[]).includes(eff.hero) ? eff.hero : ""} options={HERO_STYLES} labels={LABELS.hero} onChange={(v) => setTok("hero", v)} />
              {base.layout && base.layout !== "grid" ? (
                <p className="rounded-xl bg-mist p-3 text-[12px] text-muted">This design shows your products as a {base.layout === "table" ? "price table" : base.layout}. Pick a minimal design to use grid, list or masonry layouts.</p>
              ) : (
                <Choice label="Products" value={eff.productLayout ?? "grid"} options={PRODUCT_LAYOUTS} labels={LABELS.productLayout} onChange={(v) => setTok("productLayout", v)} />
              )}
              <Choice label="Product photos" value={eff.imageRatio ?? "square"} options={IMAGE_RATIOS} labels={LABELS.imageRatio} onChange={(v) => setTok("imageRatio", v)} />
            </Group>

            <Group title="Shape & rhythm">
              <Choice label="Buttons" value={eff.button ?? "pill"} options={BUTTON_STYLES} labels={LABELS.button} onChange={(v) => setTok("button", v)} />
              <div>
                <p className="mb-1 text-[12.5px] font-medium">Corners · {LABELS.radius[eff.radius]}</p>
                <LiquidSlider label="Corner roundness" min={0} max={4} value={RADII.indexOf(eff.radius)} onChange={(v) => setTok("radius", RADII[v])} />
              </div>
              <div>
                <p className="mb-1 text-[12.5px] font-medium">Spacing · {LABELS.density[eff.density ?? "cozy"]}</p>
                <LiquidSlider label="Spacing between sections" min={0} max={2} value={DENSITIES.indexOf(eff.density ?? "cozy")} onChange={(v) => setTok("density", DENSITIES[v])} />
              </div>
              <label className="flex items-center justify-between gap-3 text-[13px] font-medium">
                Uppercase headings
                <LiquidToggle label="Uppercase headings" checked={eff.headingCase === "upper"} onChange={(on) => setTok("headingCase", on ? "upper" : "normal")} />
              </label>
            </Group>

            <Group title="Section styles">
              <Choice label="Our story" value={eff.storyStyle ?? "split"} options={STORY_STYLES} labels={LABELS.storyStyle} onChange={(v) => setTok("storyStyle", v)} />
              <Choice label="Reviews" value={eff.testimonialStyle ?? "cards"} options={TESTIMONIAL_STYLES} labels={LABELS.testimonialStyle} onChange={(v) => setTok("testimonialStyle", v)} />
              <Choice label="FAQ" value={eff.faqStyle ?? "accordion"} options={FAQ_STYLES} labels={LABELS.faqStyle} onChange={(v) => setTok("faqStyle", v)} />
              <Choice label="Contact" value={eff.contactStyle ?? "cards"} options={CONTACT_STYLES} labels={LABELS.contactStyle} onChange={(v) => setTok("contactStyle", v)} />
            </Group>

            <Field label="Announcement strip" hint="Thin bar above your header. Leave empty to hide.">
              <Input value={s.announcement ?? ""} onChange={(e) => set("announcement", e.target.value)} placeholder="Free delivery across India · 7-day returns" />
            </Field>
          </section>
        )}

        {tab === "fonts" && (
          <section className="space-y-5 rounded-2xl border border-line bg-white p-4">
            <Group title="Font pairings">
              <div className="grid grid-cols-2 gap-2">
                {FONT_PAIRINGS.map((p) => {
                  const on = eff.headingFont === p.heading && eff.bodyFont === p.body;
                  return (
                    <button key={p.id} type="button" onClick={() => setTokens((x) => ({ ...x, headingFont: p.heading, bodyFont: p.body }))} className={cn("rounded-xl border-2 p-3 text-left transition hover:-translate-y-0.5", on ? "border-brand bg-brand-50" : "border-line")}>
                      <span className="block truncate text-[20px] leading-tight" style={{ fontFamily: fontStack(p.heading) }}>
                        {p.name}
                      </span>
                      <span className="mt-1 block truncate text-[12px] text-muted" style={{ fontFamily: fontStack(p.body) }}>
                        {p.mood}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Group>
            <div className="flex flex-wrap gap-1.5">
              {(["all", "sans", "serif", "display", "mono", "script"] as const).map((c) => (
                <button key={c} type="button" onClick={() => setFontCat(c)} className={cn("rounded-full px-3 py-1 text-[12px] font-semibold capitalize", fontCat === c ? "bg-ink text-white" : "bg-mist text-muted")}>
                  {c}
                </button>
              ))}
            </div>
            {(
              [
                ["headingFont", "Headings"],
                ["bodyFont", "Body text"],
              ] as const
            ).map(([k, label]) => (
              <Group key={k} title={`${label} · ${eff[k] ?? "Template default"}`}>
                <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto pr-1">
                  <button type="button" onClick={() => setTok(k, undefined)} className={cn("rounded-lg border px-2.5 py-2 text-left text-[13px]", !tokens[k] ? "border-brand bg-brand-50" : "border-line")}>
                    Template default
                  </button>
                  {shownFonts.map((f) => (
                    <button key={f.family} type="button" onClick={() => setTok(k, f.family)} className={cn("truncate rounded-lg border px-2.5 py-2 text-left text-[15px] transition hover:border-ink", eff[k] === f.family ? "border-brand bg-brand-50" : "border-line")} style={{ fontFamily: fontStack(f.family) }}>
                      {f.family}
                    </button>
                  ))}
                </div>
              </Group>
            ))}
          </section>
        )}

        {tab === "text" && (
          <section className="space-y-4 rounded-2xl border border-line bg-white p-4">
            <Field label="Small line above the headline" hint="Make it feel personal.">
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
              <div className="grid grid-cols-4 gap-2">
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
          <section className="rounded-2xl border border-line bg-white p-4">
            <p className="text-[13px] text-muted">Drag to reorder. Switch off what you don&apos;t need. Rename headings to sound like you.</p>
            <DndContext id="storefront-sections" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={s.sections.map((x) => x.id)} strategy={verticalListSortingStrategy}>
                <ul className="mt-3 space-y-2" aria-label="Storefront sections">
                  {s.sections.map((sec) => (
                    <SortableSection
                      key={sec.id}
                      sec={sec}
                      onToggle={(on) => set("sections", s.sections.map((x) => (x.id === sec.id ? { ...x, enabled: on } : x)))}
                      onTitle={(v) => set("sections", s.sections.map((x) => (x.id === sec.id ? { ...x, title: v } : x)))}
                    />
                  ))}
                </ul>
              </SortableContext>
            </DndContext>
          </section>
        )}

        {tab === "contact" && (
          <section className="space-y-4 rounded-2xl border border-line bg-white p-4">
            <div className="grid gap-3 sm:grid-cols-2">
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
                <span className="flex h-full items-center bg-mist px-3 text-[13px] text-muted">/store/</span>
                <input name="subdomain" value={sub} onChange={(e) => setSub(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} className="h-full flex-1 px-3 text-[15px] outline-none" aria-label="Store address" />
              </div>
            </Field>
          </section>
        )}
      </div>

      {/* ── Live preview + publish ── */}
      <div className="min-w-0 space-y-3 xl:sticky xl:top-20 xl:self-start">
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white p-2">
          <div className="flex rounded-xl bg-mist p-1">
            {(Object.keys(DEVICES) as Device[]).map((k) => {
              const D = DEVICES[k];
              return (
                <button key={k} type="button" onClick={() => setDevice(k)} className={cn("flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition", device === k ? "bg-white text-ink shadow-sm" : "text-muted")} aria-pressed={device === k}>
                  <D.icon className="size-4" /> <span className="hidden sm:inline">{D.label}</span>
                </button>
              );
            })}
          </div>
          <button type="button" onClick={() => setTokens({})} disabled={!customised} className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-[12.5px] font-semibold text-muted transition hover:bg-mist hover:text-ink disabled:opacity-40">
            <RotateCcw className="size-3.5" /> Reset to template
          </button>
          <span className="ml-auto hidden font-mono text-[11px] text-muted md:block">/store/{subdomain} · live preview</span>
        </div>
        <div ref={box} className="relative h-[min(72dvh,820px)] min-h-[520px] overflow-hidden rounded-3xl border border-line bg-[repeating-conic-gradient(#f3f4f6_0_25%,#fff_0_50%)] bg-[length:22px_22px] shadow-card">
          <div
            className="absolute left-1/2 top-0 origin-top overflow-hidden bg-white shadow-lift transition-[width] duration-300"
            style={{ width: devW, height: boxSize.h / scale, transform: `translateX(-50%) scale(${scale})`, borderRadius: device === "desktop" ? 0 : 28 / scale }}
          >
            <iframe ref={frame} src={`/store/${subdomain}/preview`} title="Live storefront preview" className="size-full border-0" onLoad={post} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-white p-3">
          <LiquidToggle label={live ? "Published" : "Draft"} checked={live} onChange={setLive} />
          <span className="min-w-0 flex-1">
            <span className="block text-[13.5px] font-semibold">{live ? "Published" : "Draft — hidden from customers"}</span>
            <span className="text-[12px] text-muted">{live ? "Anyone with the link can shop." : "Only you can preview it."}</span>
          </span>
          <CopyButton text={url} />
          <a href={`/store/${subdomain}`} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-[13px] font-semibold hover:border-ink">
            <ExternalLink className="size-3.5" /> Open
          </a>
          <SubmitButton size="md" arrow>
            Save storefront
          </SubmitButton>
        </div>
      </div>
    </form>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-faint">{title}</h3>
      {children}
    </div>
  );
}

function Choice<T extends string>({ label, value, options, labels, onChange }: { label: string; value: string; options: readonly T[]; labels: Record<T, string>; onChange: (v: T) => void }) {
  return (
    <div>
      <p className="mb-1.5 text-[12.5px] font-medium">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button key={o} type="button" onClick={() => onChange(o)} className={cn("rounded-full border px-3 py-1.5 text-[12px] font-medium transition", value === o ? "border-ink bg-ink text-white" : "border-line text-muted hover:border-ink hover:text-ink")} aria-pressed={value === o}>
            {labels[o]}
          </button>
        ))}
      </div>
    </div>
  );
}

function SortableSection({ sec, onToggle, onTitle }: { sec: StorefrontSection; onToggle: (on: boolean) => void; onTitle: (v: string) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: sec.id });
  const meta = SECTION_LABEL[sec.type];
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn("flex items-center gap-3 rounded-2xl border bg-white p-3 transition", isDragging ? "z-10 border-brand shadow-lift" : "border-line", !sec.enabled && "opacity-60")} data-section={sec.id}>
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
      <LiquidToggle label={`${sec.enabled ? "Hide" : "Show"} ${meta.label}`} checked={sec.enabled} onChange={onToggle} />
    </li>
  );
}
