"use client";

import { useMemo, useState, useTransition } from "react";
import { ArrowLeft, ArrowRight, Check, Loader2, PartyPopper, Search, Sparkles } from "lucide-react";
import { Input, Label, Select } from "@/components/ui/Form";
import { Button } from "@/components/ui/Button";
import { Img } from "@/components/ui/Bits";
import { UploadDrop } from "@/features/onboarding/components/Pieces";
import { COUNTRIES, PLATFORMS, suggestPlatforms } from "@/features/onboarding/data";
import { LOGO_PALETTES, logoDataUri } from "@/features/onboarding/logo";
import { cn } from "@/lib/utils";
import { finishSetupAction, saveSetupStepAction } from "../actions";
import { SETUP_STEPS, type SetupKey } from "../complete";
import type { TypeChoice } from "../queries";

export type SetupInitial = {
  firstName: string;
  done: Record<SetupKey, boolean>;
  idea: string;
  typeKey: string;
  brand: string;
  logo: string | null;
  country: string;
  state: string;
  city: string;
  platforms: string[];
  phone: string;
  suggestions: string[];
};

const COPY: Record<SetupKey, { title: string; accent: string; body: string }> = {
  idea: { title: "What do you want to", accent: "build?", body: "One honest sentence is plenty — “Hand-made candles for calm homes”. You can change it any time." },
  type: { title: "Which kind of business", accent: "is it?", body: "Pick the closest fit and we'll tune your whole panel — checklists, designs and tips — to it." },
  brand: { title: "What will you", accent: "call it?", body: "Your brand name goes on your store, invoices and packages. No logo yet? We'll make you a mark." },
  where: { title: "Where are you", accent: "based?", body: "This sets your taxes, delivery zones and the people we connect you with." },
  platforms: { title: "How will you", accent: "sell?", body: "Choose everything that applies — you can add more later. Each one switches on the right tools." },
  phone: { title: "Where can we", accent: "reach you?", body: "A real person from our team will say hello and help with your first week. No spam, ever." },
};

export function SetupFlow({ init, types }: { init: SetupInitial; types: TypeChoice[] }) {
  const firstOpen = SETUP_STEPS.findIndex((s) => !init.done[s.key]);
  const [i, setI] = useState(Math.max(0, firstOpen));
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [celebrate, setCelebrate] = useState(false);

  const [idea, setIdea] = useState(init.idea);
  const [typeKey, setTypeKey] = useState(init.typeKey);
  const [suggestions, setSuggestions] = useState(init.suggestions);
  const [search, setSearch] = useState("");
  const [brand, setBrand] = useState(init.brand);
  const [logo, setLogo] = useState<string | null>(init.logo);
  const [palette, setPalette] = useState<number | null>(null);
  const [country, setCountry] = useState(init.country);
  const [state, setState] = useState(init.state);
  const [city, setCity] = useState(init.city);
  const [platforms, setPlatforms] = useState<string[]>(init.platforms);
  const [phone, setPhone] = useState(init.phone);
  // The business type decides which "how it works" cards come ticked (travel agency → routes and fares).
  const pickType = (k: string) => { setTypeKey(k); if (!platforms.length) { const s = suggestPlatforms(k); if (s.length) setPlatforms(s); } };
  const [confirm, setConfirm] = useState(false);

  const key = SETUP_STEPS[i]!.key;
  const copy = COPY[key];
  const last = i === SETUP_STEPS.length - 1;
  const states = COUNTRIES.find((c) => c.code === country)?.states ?? [];

  const shownTypes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q) return types.filter((t) => `${t.name} ${t.sector} ${t.tagline ?? ""}`.toLowerCase().includes(q)).slice(0, 24);
    return types.slice(0, 24);
  }, [types, search]);
  const suggested = suggestions.map((s) => types.find((t) => t.slug === s)).filter(Boolean) as TypeChoice[];

  const payload = (): unknown => {
    switch (key) {
      case "idea": return { idea };
      case "type": return { typeKey };
      case "brand": return { name: brand, logoUrl: logo, logoStyle: !logo && palette !== null ? { shape: "squircle", font: "serif", ...LOGO_PALETTES[palette] } : !logo ? { shape: "squircle", font: "serif", ...LOGO_PALETTES[0] } : undefined };
      case "where": return { country, state, city };
      case "platforms": return { platforms };
      case "phone": return { phone, confirm };
    }
  };

  const next = () => {
    setError(null);
    start(async () => {
      const r = await saveSetupStepAction(key, payload());
      if (!r.ok) return setError(r.error);
      if (key === "idea") setSuggestions(r.suggestions ?? []);
      if (key === "brand" && r.logo) setLogo(r.logo);
      if (!last) return setI(i + 1);
      setCelebrate(true);
      const f = await finishSetupAction(); // redirects to /engine on success
      if (f && !f.ok) {
        setCelebrate(false);
        setError(f.error);
      }
    });
  };

  if (celebrate) {
    return (
      <div className="grid min-h-[60dvh] place-items-center text-center">
        <div>
          <span className="mx-auto grid size-16 animate-pulse-ring place-items-center rounded-full bg-brand text-white"><PartyPopper className="size-8" /></span>
          <h1 className="mt-5 font-display text-3xl font-bold tracking-tight">Setting up {brand || "your business"}…</h1>
          <p className="mt-2 text-muted">Building your storefront and tuning your panel. One moment.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-28 pt-6 sm:pt-10">
      <ol className="mb-8 flex items-center gap-1.5" aria-label="Setup progress">
        {SETUP_STEPS.map((s, n) => (
          <li key={s.key} className="min-w-0 flex-1">
            <div className={cn("h-1.5 rounded-full transition-colors", n < i ? "bg-brand" : n === i ? "bg-brand/60" : "bg-line")} />
            <p className={cn("mt-1.5 hidden truncate text-[11px] font-semibold sm:block", n === i ? "text-ink" : "text-faint")}>
              {n < i && <Check className="mr-0.5 inline size-3 text-brand" />}{s.label}
            </p>
          </li>
        ))}
      </ol>

      <p className="eyebrow text-brand">{i === 0 && init.firstName ? `Welcome, ${init.firstName} · ` : ""}Step {i + 1} of {SETUP_STEPS.length}</p>
      <h1 className="mt-2 font-display text-[32px] font-bold leading-[1.05] tracking-[-0.035em] sm:text-[42px]">
        {copy.title} <span className="font-serif font-normal italic tracking-normal text-brand">{copy.accent}</span>
      </h1>
      <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-muted">{copy.body}</p>

      <div className="mt-7">
        {key === "idea" && (
          <div>
            <Label htmlFor="idea">Your idea</Label>
            <Input id="idea" value={idea} onChange={(e) => setIdea(e.target.value)} maxLength={100} placeholder="e.g. Hand-made lighting for calm homes" className="h-14 text-[17px]" autoFocus />
            <p className="mt-1.5 text-[12.5px] text-faint">{idea.length}/100</p>
          </div>
        )}

        {key === "type" && (
          <div className="space-y-5">
            {suggested.length > 0 && (
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold"><Sparkles className="size-4 text-brand" /> Best matches for “{idea}”</p>
                <TypeGrid items={suggested} value={typeKey} onPick={pickType} />
              </div>
            )}
            <div>
              <div className="relative mb-3">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-faint" />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search 300+ business types" className="pl-10" aria-label="Search business types" />
              </div>
              <TypeGrid items={shownTypes} value={typeKey} onPick={pickType} />
              <button type="button" onClick={() => setTypeKey("custom_idea")} className={cn("mt-3 w-full rounded-2xl border px-4 py-3 text-left text-[14px]", typeKey === "custom_idea" ? "border-brand bg-brand/5 font-semibold" : "border-dashed border-line hover:border-ink")}>
                Mine is something new — none of these fit
              </button>
            </div>
          </div>
        )}

        {key === "brand" && (
          <div className="space-y-5">
            <div>
              <Label htmlFor="brand">Brand name</Label>
              <Input id="brand" value={brand} onChange={(e) => setBrand(e.target.value)} maxLength={80} placeholder="e.g. Halo Decor" className="h-14 text-[17px]" autoFocus />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <UploadDrop kind="logo" value={logo} onChange={(u) => { setLogo(u); if (u) setPalette(null); }} label="Upload your logo" hint="JPG, PNG, WebP or SVG" square />
              <div>
                <p className="mb-1.5 text-[13px] font-medium">…or pick a generated mark</p>
                <div className="grid grid-cols-4 gap-2">
                  {LOGO_PALETTES.map((p, n) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <button key={n} type="button" onClick={() => { setPalette(n); setLogo(null); }} aria-label={`Mark style ${n + 1}`} className={cn("overflow-hidden rounded-2xl border-2 transition", palette === n && !logo ? "border-brand shadow-glow" : "border-transparent hover:border-line")}>
                      <img src={logoDataUri(brand || "Brand", { shape: "squircle", font: "serif", ...p })} alt="" className="aspect-square w-full" />
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-[12px] text-faint">Skipping both? We&apos;ll draw a monogram for you.</p>
              </div>
            </div>
          </div>
        )}

        {key === "where" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="country">Country</Label>
              <Select id="country" value={country} onChange={(e) => { setCountry(e.target.value); setState(""); }}>
                {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.flag} {c.name}</option>)}
              </Select>
            </div>
            <div>
              <Label htmlFor="state">State / region</Label>
              <Select id="state" value={state} onChange={(e) => setState(e.target.value)}>
                <option value="">Choose…</option>
                {states.map((s) => <option key={s}>{s}</option>)}
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="city">City <span className="font-normal text-faint">· optional</span></Label>
              <Input id="city" value={city} onChange={(e) => setCity(e.target.value)} maxLength={60} placeholder="e.g. Pune" />
            </div>
          </div>
        )}

        {key === "platforms" && (
          <div className="grid gap-3 sm:grid-cols-2">
            {PLATFORMS.map((p) => {
              const on = platforms.includes(p.key);
              return (
                <button key={p.key} type="button" aria-pressed={on} onClick={() => setPlatforms(on ? platforms.filter((x) => x !== p.key) : [...platforms, p.key])} className={cn("flex items-center gap-3 rounded-2xl border p-3 text-left transition", on ? "border-brand bg-brand/5 shadow-card" : "border-line bg-white hover:border-ink/30")}>
                  <Img src={p.image} alt="" className="size-16 shrink-0 rounded-xl" />
                  <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-semibold">{p.label}</span><span className="block text-[12.5px] leading-snug text-muted">{p.blurb}</span></span>
                  <span className={cn("grid size-6 shrink-0 place-items-center rounded-full border", on ? "border-brand bg-brand text-white" : "border-line")}>{on && <Check className="size-3.5" />}</span>
                </button>
              );
            })}
          </div>
        )}

        {key === "phone" && (
          <div className="max-w-md space-y-4">
            <div>
              <Label htmlFor="phone">Mobile number</Label>
              <Input id="phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98200 00000" className="h-14 text-[17px]" autoComplete="tel" />
            </div>
            <label className="flex cursor-pointer items-start gap-2.5 text-[14px]">
              <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-1 size-4 accent-[#0a6ad8]" />
              <span>Yes, this is my number — Sky Brand may call or WhatsApp me about my business.</span>
            </label>
          </div>
        )}
      </div>

      {error && <p role="alert" className="mt-5 rounded-xl bg-sale/10 px-4 py-3 text-[14px] text-sale">{error}</p>}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/90 pb-safe backdrop-blur-xl">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <Button type="button" variant="ghost" onClick={() => { setError(null); setI(Math.max(0, i - 1)); }} disabled={i === 0 || pending}><ArrowLeft className="size-4" /> Back</Button>
          <Button type="button" size="lg" onClick={next} disabled={pending}>
            {pending && <Loader2 className="size-4 animate-spin" />}
            {last ? "Finish & open my dashboard" : "Continue"} {!pending && <ArrowRight className="size-4" />}
          </Button>
        </div>
      </div>
    </div>
  );
}

function TypeGrid({ items, value, onPick }: { items: TypeChoice[]; value: string; onPick: (slug: string) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
      {items.map((t) => (
        <button key={t.slug} type="button" aria-pressed={value === t.slug} onClick={() => onPick(t.slug)} className={cn("overflow-hidden rounded-2xl border text-left transition", value === t.slug ? "border-brand shadow-glow ring-2 ring-brand/30" : "border-line bg-white hover:-translate-y-0.5 hover:shadow-lift")}>
          <Img src={t.image} alt="" className="h-20 w-full" />
          <span className="block p-2.5"><span className="block text-[13.5px] font-semibold leading-tight">{t.name}</span><span className="block text-[11.5px] text-faint">{t.sector}</span></span>
        </button>
      ))}
    </div>
  );
}
