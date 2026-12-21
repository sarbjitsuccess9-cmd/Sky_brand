"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BadgeCheck, Building2, CheckCircle2, LifeBuoy, Lock, Pencil, Plus, ShieldCheck, Sparkles, X } from "lucide-react";
import { media } from "@/lib/media";
import { discountPercent, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { GoogleButton } from "@/features/auth/components/AuthForms";
import { ProgramNotice } from "@/features/programs/components/ProgramNotice";
import { checkProgramAction, type ProgramCheck } from "@/features/programs/actions";
import { useWizard } from "./WizardProvider";
import { ChoiceCard, StepHeader, TextField, UploadDrop } from "./Pieces";
import { COUNTRIES, DOCS, LEGAL_ENTITIES, PLATFORMS, suggestPlatforms, suggestionChips, type Platform } from "../data";
import type { DocMode } from "../types";

export type CategoryLite = { id: number; name: string; image: string | null };

/* ── 4 · Platform ──────────────────────────────────────────────────────────────────────── */
export function StepPlatform() {
  const { draft, update } = useWizard();
  const suggested = suggestPlatforms(draft.typeKey, draft.typeName);
  const suggestedAllBooking = suggested.length > 0 && suggested.every((k) => PLATFORMS.find((x) => x.key === k)?.model);
  // First visit with a business type chosen on step 1: tick the matching ways of working for them (they can change it).
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    if (!draft.platforms.length && suggested.length) update({ platforms: suggested, ...(suggestedAllBooking ? { skipProduct: true } : {}) }); // booking-style businesses open without a first product
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const toggle = (k: string) => update({ platforms: draft.platforms.includes(k) ? draft.platforms.filter((x) => x !== k) : [...draft.platforms, k] });
  const classic = PLATFORMS.filter((p) => !p.model), booking = PLATFORMS.filter((p) => p.model);
  return (
    <div>
      <StepHeader step={4} label="How it works" title="How will your business" accent="sell?" subtitle="Pick everything that applies. We switch on the right tools — a cart for products, or routes, rooms, slots, tickets and quotes when a cart doesn't fit." />
      {suggested.length > 0 && <p className="mb-3 rounded-xl bg-brand-50 px-4 py-2.5 text-[13.5px]">For a <b>{draft.typeName}</b> we ticked <b>{suggested.map((k) => PLATFORMS.find((x) => x.key === k)?.label).join(" + ")}</b>. Change it if that's not how you work.</p>}
      {((suggestedAllBooking ? [["Pick how people book", booking], ["Or sell products with a cart", classic]] : [["", classic], ["Or when people book, not buy", booking]]) as [string, Platform[]][]).map(([title, items], gi) => (
        <div key={gi}>
          {title && <h3 className="mb-3 mt-8 font-display text-lg font-bold tracking-tight">{title}</h3>}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {items.map((p) => (
              <ChoiceCard key={p.key} selected={draft.platforms.includes(p.key)} onClick={() => toggle(p.key)} image={p.image} title={p.label} body={p.blurb} />
            ))}
          </div>
        </div>
      ))}
      <p className="mt-4 text-[13px] text-muted">
        {draft.platforms.length ? `${draft.platforms.length} selected` : "Nothing selected yet"} · you can change this later in your Engine.
      </p>
    </div>
  );
}

/* ── 5 · Product ───────────────────────────────────────────────────────────────────────── */
export function StepProduct({ categories }: { categories: CategoryLite[] }) {
  const { draft, update } = useWizard();
  const off = discountPercent(draft.productPrice, draft.productMrp);
  const creating = draft.categoryId === -1;

  if (draft.skipProduct) {
    return (
      <div>
        <StepHeader step={5} label="Your first product" title="Products can" accent="wait." subtitle="Your storefront launches now and shows “first collection coming soon”. Add products any time from Engine → Products." image={media.wizard.orders} />
        <button type="button" onClick={() => update({ skipProduct: false })} className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand/40 bg-brand-50 py-8 font-semibold text-brand transition hover:border-brand">
          <Plus className="size-5" /> Actually, let me add my first product
        </button>
      </div>
    );
  }

  return (
    <div>
      <StepHeader step={5} label="Your first product" title="Put your first product on the" accent="shelf." subtitle="One product is enough to open. Add a sample photo — we'll crop it for every screen." image={media.wizard.orders} />

      <h2 className="mb-3 font-display text-lg font-bold tracking-tight">Category</h2>
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
        {categories.map((c) => (
          <motion.button
            key={c.id}
            type="button"
            whileHover={{ y: -2 }}
            onClick={() => update({ categoryId: c.id, categoryName: c.name, newCategory: "" })}
            aria-pressed={draft.categoryId === c.id}
            className={cn("group overflow-hidden rounded-2xl border bg-white text-left transition", draft.categoryId === c.id ? "border-brand ring-2 ring-brand" : "border-line hover:shadow-card")}
          >
            <div className="aspect-square overflow-hidden bg-mist">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.image ?? ""} alt="" loading="lazy" className="size-full object-cover transition duration-500 group-hover:scale-110" />
            </div>
            <p className="line-clamp-2 p-2 text-[12px] font-semibold leading-tight">{c.name}</p>
          </motion.button>
        ))}
        <button
          type="button"
          onClick={() => update({ categoryId: -1, categoryName: null })}
          aria-pressed={creating}
          className={cn("grid place-items-center rounded-2xl border-2 border-dashed p-2 text-center transition", creating ? "border-brand bg-brand-50 text-brand" : "border-line text-muted hover:border-brand hover:text-brand")}
        >
          <span>
            <Plus className="mx-auto size-6" />
            <span className="mt-1 block text-[12px] font-semibold leading-tight">I have a new product category</span>
          </span>
        </button>
      </div>
      <AnimatePresence>
        {creating && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="pt-4">
              <TextField id="w-newcat" autoFocus label="Name your category" value={draft.newCategory} onChange={(v) => update({ newCategory: v, categoryId: -1 })} placeholder="e.g. Handmade lighting" maxLength={80} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_220px]">
        <div className="space-y-4">
          <TextField id="w-pname" label="Product name" value={draft.productName} onChange={(v) => update({ productName: v })} placeholder="e.g. Walnut desk lamp" maxLength={150} />
          <div className="grid grid-cols-3 gap-3">
            <TextField id="w-price" label="Your price" prefix="₹" inputMode="decimal" value={draft.productPrice} onChange={(v) => update({ productPrice: v.replace(/[^0-9.]/g, "") })} placeholder="1499" />
            <TextField id="w-mrp" label="MRP (optional)" prefix="₹" inputMode="decimal" value={draft.productMrp} onChange={(v) => update({ productMrp: v.replace(/[^0-9.]/g, "") })} placeholder="1999" />
            <TextField id="w-stock" label="Stock" inputMode="numeric" value={draft.productStock} onChange={(v) => update({ productStock: v.replace(/[^0-9]/g, "") })} placeholder="25" />
          </div>
          {off > 0 && <p className="text-[13px] font-semibold text-ok">Customers see {off}% off — {formatINR(draft.productMrp)} → {formatINR(draft.productPrice)}</p>}
          <UploadDrop kind="product" value={draft.productImage} onChange={(url) => update({ productImage: url })} label="Add a sample photo" hint="A phone photo near a window is perfect" />
        </div>
        <div className="hidden overflow-hidden rounded-2xl border border-line bg-white lg:block">
          <div className="aspect-square bg-mist">
            {draft.productImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={draft.productImage} alt="" className="size-full object-cover" />
            ) : (
              <div className="grid size-full place-items-center text-center text-[12px] text-faint">Your photo<br />shows here</div>
            )}
          </div>
          <div className="p-3">
            <p className="line-clamp-2 text-[13px] font-semibold">{draft.productName || "Your product"}</p>
            <p className="mt-1 font-display text-lg font-bold">{draft.productPrice ? formatINR(draft.productPrice) : "₹ —"}</p>
          </div>
        </div>
      </div>
      <button type="button" onClick={() => update({ skipProduct: true })} className="mt-6 text-sm font-semibold text-muted underline-offset-4 hover:text-ink hover:underline">
        I&apos;ll add products later
      </button>
    </div>
  );
}

/* ── 6 · About ─────────────────────────────────────────────────────────────────────────── */
export function StepAbout() {
  const { draft, update } = useWizard();
  const chips = suggestionChips(draft.typeCategory, draft.platforms);
  const setDoc = (key: (typeof DOCS)[number]["key"], patch: Partial<(typeof draft.docs)["gst"]>) => update({ docs: { ...draft.docs, [key]: { ...draft.docs[key], ...patch } } });

  return (
    <div>
      <StepHeader step={6} label="About & documents" title="Tell people what you" accent="do." subtitle="A few honest lines become your storefront story. Then tell us which documents you already have — we file the rest with you." image={media.wizard.docs} />
      <label htmlFor="w-desc" className="block">
        <span className="mb-1.5 block text-[13px] font-semibold">What does your business do?</span>
        <textarea
          id="w-desc"
          value={draft.description}
          onChange={(e) => update({ description: e.target.value })}
          rows={4}
          maxLength={1200}
          placeholder="We make hand-turned walnut lamps in Pune and deliver across India. Every lamp is built by a father–son workshop over eleven days."
          className="w-full rounded-2xl border border-line bg-white p-4 text-[15px] leading-relaxed outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
        />
      </label>
      <div className="mt-2 flex flex-wrap gap-2">
        {chips.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => update({ description: draft.description.includes(c) ? draft.description : `${draft.description.trim()}${draft.description.trim() ? " · " : ""}${c}` })}
            className="rounded-full bg-white px-3 py-1.5 text-[13px] text-muted ring-1 ring-line transition hover:text-ink hover:ring-ink/30"
          >
            <Plus className="mr-1 inline size-3" />
            {c}
          </button>
        ))}
      </div>

      <h2 className="mb-3 mt-9 font-display text-lg font-bold tracking-tight">Business structure</h2>
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {LEGAL_ENTITIES.map((l) => (
          <button
            key={l.value || "none"}
            type="button"
            onClick={() => update({ legal: l.value })}
            aria-pressed={draft.legal === l.value}
            className={cn("rounded-2xl border p-3 text-left transition", draft.legal === l.value ? "border-brand bg-brand-50 ring-2 ring-brand" : "border-line bg-white hover:border-ink/20")}
          >
            <Building2 className={cn("mb-2 size-5", draft.legal === l.value ? "text-brand" : "text-faint")} />
            <span className="block text-[13px] font-semibold leading-tight">{l.label}</span>
            <span className="mt-0.5 block text-[11px] leading-snug text-muted">{l.blurb}</span>
          </button>
        ))}
      </div>

      <h2 className="mb-3 mt-9 font-display text-lg font-bold tracking-tight">Documents</h2>
      <div className="space-y-3">
        {DOCS.map((doc) => {
          const v = draft.docs[doc.key];
          return (
            <div key={doc.key} className={cn("rounded-2xl border bg-white p-4 transition", v.mode === "have" ? "border-ok/40" : v.mode === "help" ? "border-brand/40" : "border-line")}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className={cn("grid size-10 place-items-center rounded-xl", v.mode === "have" ? "bg-ok/10 text-ok" : v.mode === "help" ? "bg-brand-50 text-brand" : "bg-mist text-faint")}>
                    {v.mode === "have" ? <BadgeCheck className="size-5" /> : v.mode === "help" ? <LifeBuoy className="size-5" /> : <ShieldCheck className="size-5" />}
                  </span>
                  <span>
                    <span className="block font-semibold">{doc.label}</span>
                    <span className="text-[12px] text-muted">{doc.blurb}</span>
                  </span>
                </div>
                <div className="grid grid-cols-3 rounded-full bg-mist p-1 text-[12px] font-semibold">
                  {(
                    [
                      ["have", "I have it"],
                      ["help", "Help me get it"],
                      ["skip", "Later"],
                    ] as [DocMode, string][]
                  ).map(([m, label]) => (
                    <button key={m} type="button" onClick={() => setDoc(doc.key, { mode: m })} className={cn("rounded-full px-3 py-1.5 transition", v.mode === m ? "bg-white text-ink shadow-card" : "text-muted hover:text-ink")}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <AnimatePresence initial={false}>
                {v.mode === "have" && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                    <div className="grid gap-3 pt-4 sm:grid-cols-2">
                      <TextField id={`w-doc-${doc.key}`} label={`${doc.label} number`} value={v.number} onChange={(x) => setDoc(doc.key, { number: x.toUpperCase() })} placeholder={doc.placeholder} maxLength={40} />
                      <UploadDrop kind="doc" accept="image/*,application/pdf" value={v.file} onChange={(url) => setDoc(doc.key, { file: url })} label="Upload certificate" hint="PDF or photo · optional" />
                    </div>
                  </motion.div>
                )}
                {v.mode === "help" && (
                  <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pt-3 text-[13px] text-brand">
                    Your advisor will file this with you — it shows up in Engine → Documents.
                  </motion.p>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ── 7 · You (contact + review) ────────────────────────────────────────────────────────── */
export function StepContact({ signedIn }: { signedIn: { name: string; email: string } | null }) {
  const { draft, update, go, password, setPassword } = useWizard();
  const country = COUNTRIES.find((c) => c.code === draft.country);
  // Already in a program (any type)? Say so as soon as the email or mobile is typed.
  const [existing, setExisting] = useState<Extract<ProgramCheck, { found: true }> | null>(null);
  useEffect(() => {
    if (signedIn) return;
    const t = setTimeout(() => {
      checkProgramAction(draft.email, draft.mobile).then((r) => setExisting(r.found ? r : null), () => setExisting(null));
    }, 600);
    return () => clearTimeout(t);
  }, [draft.email, draft.mobile, signedIn]);
  const rows: [string, string, number][] = [
    ["Idea", draft.ideaName || draft.typeName || "—", 1],
    ["Brand", draft.brandName || "—", 2],
    ["Where", [draft.city, draft.state, country?.name].filter(Boolean).join(", ") || "—", 3],
    ["Sells via", draft.platforms.map((p) => PLATFORMS.find((x) => x.key === p)?.label).filter(Boolean).join(", ") || "—", 4],
    ["First product", draft.skipProduct ? "Adding later" : draft.productName ? `${draft.productName} · ${formatINR(draft.productPrice)}` : "—", 5],
  ];
  return (
    <div>
      <StepHeader step={7} label="You" title="Last step — how do we" accent="reach you?" subtitle="This creates your free account and signs you in. Your advisor uses these details to help you launch — nothing else." image={media.people.startup} />

      {signedIn ? (
        <div className="flex items-center gap-4 rounded-2xl border border-ok/30 bg-ok/5 p-4">
          <CheckCircle2 className="size-6 text-ok" />
          <div>
            <p className="font-semibold">Signed in as {signedIn.name}</p>
            <p className="text-[13px] text-muted">{signedIn.email} · we&apos;ll add this business to your account.</p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <GoogleButton as="business" next="/start?resume=1" label="Continue with Google — fastest" />
          <div className="flex items-center gap-3 text-[12px] text-faint">
            <span className="h-px flex-1 bg-line" /> or with email <span className="h-px flex-1 bg-line" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="w-name" label="Your full name" value={draft.name} onChange={(v) => update({ name: v })} placeholder="Meera Kulkarni" autoComplete="name" maxLength={100} />
            <TextField id="w-mobile" label="Mobile" type="tel" inputMode="tel" value={draft.mobile} onChange={(v) => update({ mobile: v.replace(/[^0-9+\s-]/g, "") })} placeholder="98xxxxxxxx" autoComplete="tel" maxLength={15} />
            <TextField id="w-email" label="Email" type="email" value={draft.email} onChange={(v) => update({ email: v })} placeholder="you@yourbrand.in" autoComplete="email" maxLength={150} />
            <TextField id="w-pass" label="Create a password" type="password" value={password} onChange={setPassword} placeholder="8+ characters" autoComplete="new-password" maxLength={72} />
          </div>
          {existing && <ProgramNotice message={existing.message} loginHref={existing.loginHref} switchHref={existing.role === "entrepreneur" ? undefined : "/programs"} />}
          <p className="flex items-center gap-2 text-[12px] text-muted">
            <Lock className="size-3.5" /> Encrypted. We never share your number. 2 months free, no card needed.
          </p>
        </div>
      )}

      <div className="mt-8 rounded-3xl border border-line bg-white p-5">
        <p className="mb-3 flex items-center gap-2 font-display text-lg font-bold">
          <Sparkles className="size-5 text-brand" /> Ready to launch
        </p>
        <dl className="divide-y divide-line">
          {rows.map(([k, v, step]) => (
            <div key={k} className="flex items-center gap-3 py-2.5">
              <dt className="w-28 shrink-0 text-[13px] text-muted">{k}</dt>
              <dd className="min-w-0 flex-1 truncate text-[14px] font-medium">{v}</dd>
              <button type="button" onClick={() => go(step)} className="grid size-8 place-items-center rounded-full text-muted transition hover:bg-mist hover:text-ink" aria-label={`Edit ${k}`}>
                <Pencil className="size-3.5" />
              </button>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

export function ErrorNote({ message, onClose, loginHref }: { message: string; onClose: () => void; loginHref?: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex items-start gap-3 rounded-2xl border border-sale/30 bg-sale/5 p-3 text-[13px] text-sale" role="alert">
      <span className="flex-1">
        {message}
        {loginHref && (
          <a href={loginHref} className="ml-1 font-semibold underline">
            Sign in
          </a>
        )}
      </span>
      <button type="button" onClick={onClose} aria-label="Dismiss">
        <X className="size-4" />
      </button>
    </motion.div>
  );
}
