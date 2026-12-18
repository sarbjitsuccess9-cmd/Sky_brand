"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, CheckCircle2, Eye, EyeOff, KeyRound, MailCheck } from "lucide-react";
import { forgotPasswordAction, loginAction, resetPasswordAction, signupAction } from "../actions";
import { USER_TYPES, inSentence, parseRole, userType, type PublicRole } from "../userTypes";
import { Button } from "@/components/ui/Button";
import { Field, FormError, Input, Select } from "@/components/ui/Form";
import { Img } from "@/components/ui/Bits";
import { markNewMemberSignup } from "@/components/ui/BrandLoader"; // new network ID: unlocks the chime on the submit gesture
import { cn } from "@/lib/utils";

export type ShopTypeOption = { id: number; name: string };
export type ProTypeOption = { key: string; label: string; registrationLabel: string };

const GOOGLE_ERRORS: Record<string, string> = {
  google_not_configured: "Google sign-in isn't switched on yet. Use your email and password for now.",
  google_state: "Your Google sign-in expired. Please try again.",
  google_cancelled: "Google sign-in was cancelled.",
  google_token: "Google didn't accept the sign-in. Please try again.",
  google_profile: "We couldn't read your Google profile. Please try again.",
  google_email: "Your Google email isn't verified yet.",
  google_blocked: "This account is paused right now. Talk to us at /support and we'll sort it out.",
  google_program: "You're already registered with another Sky Brand program — please log in to continue. You can switch program from your account.",
  google_vendor_setup: "B2B seller sign-up opens as soon as our team adds seller categories. Talk to us at /support.",
};

/* ── Google ───────────────────────────────────────────────────────────────────────────── */

export function GoogleButton({ as, next, label = "Continue with Google" }: { as: PublicRole | "shop" | "business"; next?: string; label?: string }) {
  const href = `/api/auth/google?as=${parseRole(as)}${next ? `&next=${encodeURIComponent(next)}` : ""}`;
  return (
    <a href={href} className="flex h-11 w-full items-center justify-center gap-3 rounded-full border border-line bg-white text-sm font-semibold text-ink transition hover:border-ink hover:shadow-card active:scale-[.98]">
      <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
        <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.9 3.2 14.7 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z" />
      </svg>
      {label}
    </a>
  );
}

function OrDivider() {
  return (
    <div className="flex items-center gap-3 text-[12px] text-faint">
      <span className="h-px flex-1 bg-line" /> or with email <span className="h-px flex-1 bg-line" />
    </div>
  );
}

/* ── Account-type picker ──────────────────────────────────────────────────────────────── */

export function RolePicker({ value, onChange }: { value: PublicRole; onChange: (r: PublicRole) => void }) {
  return (
    <div role="radiogroup" aria-label="Choose your account type" className="grid grid-cols-3 gap-2">
      {USER_TYPES.map((t) => {
        const on = t.role === value;
        return (
          <button
            key={t.role}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(t.role)}
            className={cn(
              "group relative overflow-hidden rounded-2xl border text-left transition duration-300 active:scale-[.97]",
              on ? "border-brand bg-brand-50 shadow-[0_10px_30px_-12px_rgb(20_99_255/0.55)]" : "border-line bg-white hover:-translate-y-0.5 hover:border-ink/30 hover:shadow-card",
            )}
          >
            <span className="relative block h-14 overflow-hidden sm:h-16">
              <Img src={t.image} alt="" className={cn("size-full transition duration-500 group-hover:scale-110", on ? "opacity-100" : "opacity-80 grayscale-[35%]")} />
              <span className="absolute inset-0 bg-gradient-to-t from-black/45 to-transparent" />
              {on && (
                <motion.span layoutId="role-check" className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-brand text-white shadow-glow">
                  <Check className="size-3" strokeWidth={3} />
                </motion.span>
              )}
            </span>
            <span className="block px-2 pb-2 pt-1.5">
              <span className={cn("block truncate text-[12.5px] font-bold leading-tight", on ? "text-brand-700" : "text-ink")}>{t.label}</span>
              <span className="mt-0.5 hidden truncate text-[11px] leading-tight text-muted sm:block">{t.blurb}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ── Screen: left story panel + right form ────────────────────────────────────────────── */

type Mode = "login" | "signup" | "forgot";

export function AuthScreen({
  mode,
  initialRole,
  next,
  error,
  notice,
  shopTypes = [],
  proTypes = [],
  sponsor,
  joinProducts = [],
  product,
  showDemo = false,
  prefill,
  simple = false,
  options,
}: {
  mode: Mode;
  initialRole: PublicRole;
  next?: string;
  error?: string;
  notice?: string;
  shopTypes?: ShopTypeOption[];
  proTypes?: ProTypeOption[];
  sponsor?: string;
  joinProducts?: JoinChoice[];
  product?: string;
  showDemo?: boolean;
  /** Details carried over when someone switches program (see src/features/programs/actions.ts). */
  prefill?: { name?: string; email?: string; mobile?: string };
  /** No `?as=` in the link: show the one-step shopper form. Everyone starts as a shopper and can switch program later; sign-in already finds the account in any table. */
  simple?: boolean;
  /** Staff-editable options (Admin → Developer → Sign in & sign up options). */
  options?: { google?: boolean; mobile?: "optional" | "required" | "hidden"; signupTitle?: string; signupSubtitle?: string; loginTitle?: string; loginSubtitle?: string };
}) {
  const [role, setRole] = useState<PublicRole>(initialRole);
  const [showPicker, setShowPicker] = useState(!simple || mode === "forgot");
  const showGoogle = options?.google !== false;
  const t = userType(role);
  const custom = role === "customer" && simple && !showPicker;
  const title = custom && mode === "login" && options?.loginTitle ? options.loginTitle : custom && mode === "signup" && options?.signupTitle ? options.signupTitle : mode === "login" ? t.title : mode === "signup" ? t.signupTitle : "Forgot your password?";
  const subtitle =
    custom && mode === "login" && options?.loginSubtitle ? options.loginSubtitle : custom && mode === "signup" && options?.signupSubtitle ? options.signupSubtitle : mode === "login"
      ? `Sign in to your ${inSentence(t.label)} account with your ${t.loginHint.toLowerCase()}.`
      : mode === "signup"
        ? t.signupLine
        : "Pick your account type and we'll email you a link to choose a new one.";

  function pick(r: PublicRole) {
    setRole(r);
    const url = new URL(window.location.href);
    url.searchParams.set("as", r);
    window.history.replaceState(null, "", url);
  }

  return (
    <div className="wrap py-5 lg:py-8">
      <div className="grid overflow-hidden rounded-3xl border border-line bg-white shadow-card lg:grid-cols-[1fr_1.1fr]">
        <aside className="relative hidden min-h-[680px] overflow-hidden bg-night lg:block">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={t.scene} initial={{ opacity: 0, scale: 1.06 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.7 }} className="absolute inset-0">
              <Img src={t.scene} alt="" className="size-full animate-pan opacity-80" loading="eager" />
            </motion.div>
          </AnimatePresence>
          <div className="absolute inset-0 bg-gradient-to-t from-night via-night/55 to-night/10" />
          <div className="absolute left-8 top-8 flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-[12px] font-semibold text-white backdrop-blur-md">
            <span className="size-2 rounded-full bg-glow shadow-[0_0_10px] shadow-glow" /> One login · seven doors
          </div>
          <div className="absolute inset-x-0 bottom-0 p-10 text-white">
            <AnimatePresence mode="wait">
              <motion.div key={role} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35 }}>
                <p className="eyebrow text-glow">Sky Brand · {t.label}</p>
                <h2 className="mt-3 font-display text-4xl font-bold leading-[1.05] tracking-tight">
                  {t.blurb.split(" ").slice(0, -1).join(" ")} <span className="font-serif font-normal italic text-gradient">{t.blurb.split(" ").slice(-1)}</span>
                </h2>
                <ul className="mt-6 space-y-2.5 text-[15px] text-white/80">
                  {t.perks.map((p) => (
                    <li key={p} className="flex items-center gap-2.5">
                      <CheckCircle2 className="size-5 shrink-0 text-glow" /> {p}
                    </li>
                  ))}
                </ul>
              </motion.div>
            </AnimatePresence>
          </div>
        </aside>

        <div className="flex justify-center p-5 sm:p-10 lg:p-12">
          <div className="w-full max-w-md">
            <p className="eyebrow text-brand">{mode === "signup" ? "Create account" : mode === "login" ? "Sign in" : "Reset password"}</p>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={`${mode}-${role}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
                <h1 className="mt-1.5 font-display text-[28px] font-bold leading-tight tracking-tight sm:text-3xl">{title}</h1>
                <p className="mt-1.5 text-[14.5px] text-muted">{subtitle}</p>
              </motion.div>
            </AnimatePresence>
            {showPicker ? (
              <div className="mt-5">
                <p className="mb-2 text-[12px] font-semibold text-muted">{mode === "login" ? "Sign in as…" : "I am a…"}</p>
                <RolePicker value={role} onChange={pick} />
              </div>
            ) : (
              <p className="mt-4 text-[13px] leading-relaxed text-muted">
                {mode === "signup"
                  ? "Just your name, email and a password — you start as a shopper. Want to sell, run a business or join the network? Switch any time from your account; your login stays one identity."
                  : "Use the email and password you signed up with — we'll find your account, whatever type it is."}{" "}
                <button type="button" onClick={() => setShowPicker(true)} className="font-semibold text-brand hover:underline">
                  {mode === "signup" ? "Sign up as a seller, partner or member instead" : "Sign in as a seller, partner or member"}
                </button>
              </p>
            )}
            <div className="mt-6">
              {notice && <p className="mb-4 rounded-xl bg-ok/10 px-4 py-3 text-[13.5px] font-medium text-ok">{notice}</p>}
              {mode === "login" && <LoginForm key={role} role={role} next={next} error={error} showGoogle={showGoogle} />}
              {mode === "signup" && <SignupForm key={role} role={role} next={next} showGoogle={showGoogle} mobileMode={options?.mobile ?? "optional"} shopTypes={shopTypes} proTypes={proTypes} sponsor={sponsor} joinProducts={joinProducts} product={product} prefill={prefill} />}
              {mode === "forgot" && <ForgotForm key={role} role={role} />}
            </div>
            {showDemo && mode === "login" && (
              <div className="mt-6 rounded-2xl border border-dashed border-line bg-mist/60 p-4 text-[12px] leading-relaxed text-muted">
                <p className="font-semibold text-ink">Demo accounts (development only)</p>
                <p>Business: meera@halodecor.in · demo1234</p>
                <p>Shopper: rhea.khanna@example.in · demo1234</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Forms ────────────────────────────────────────────────────────────────────────────── */

function PasswordInput({ id, name = "password", autoComplete, placeholder }: { id: string; name?: string; autoComplete: string; placeholder?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input id={id} name={name} type={show ? "text" : "password"} autoComplete={autoComplete} required minLength={autoComplete === "new-password" ? 8 : undefined} placeholder={placeholder ?? "••••••••"} className="pr-11" />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-faint hover:text-ink" aria-label={show ? "Hide password" : "Show password"}>
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export function LoginForm({ role, next, error, showGoogle = true }: { role: PublicRole; next?: string; error?: string; showGoogle?: boolean }) {
  const t = userType(role);
  const [state, action, pending] = useActionState(loginAction, undefined);
  const qs = (extra = "") => `?as=${role}${next ? `&next=${encodeURIComponent(next)}` : ""}${extra}`;
  return (
    <div className="space-y-4">
      {showGoogle && <GoogleButton as={role} next={next} />}
      {showGoogle && <OrDivider />}
      <form action={action} className="space-y-4">
        <input type="hidden" name="as" value={role} />
        <input type="hidden" name="next" value={next ?? ""} />
        <FormError message={state?.error ?? (error ? GOOGLE_ERRORS[error] : undefined)} />
        <Field label={t.loginHint} htmlFor="login-email">
          <Input id="login-email" name="email" type="text" inputMode="email" autoCapitalize="none" spellCheck={false} autoComplete="username" required defaultValue={state?.fields?.email} placeholder={t.loginHint === "Email" ? "you@example.com" : "you@example.com or 98xxxxxxxx"} />
        </Field>
        <Field label="Password" htmlFor="login-password">
          <PasswordInput id="login-password" autoComplete="current-password" />
        </Field>
        <div className="-mt-1 flex justify-end">
          <Link href={`/forgot${qs()}`} className="text-[13px] font-semibold text-brand hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={pending} arrow>
          {pending ? "Signing in…" : t.cta}
        </Button>
      </form>
      <p className="text-center text-sm text-muted">
        New here?{" "}
        <Link href={`/signup${qs()}`} className="font-semibold text-brand">
          {role === "entrepreneur" ? "Start your business — free to begin" : `Create a ${inSentence(t.label)} account`}
        </Link>
      </p>
    </div>
  );
}

export type JoinChoice = { id: number; name: string; price: number; image: string; kind: string | null };

export function SignupForm({ role, next, shopTypes = [], proTypes = [], sponsor, joinProducts = [], product, prefill, showGoogle = true, mobileMode = "optional" }: { role: PublicRole; next?: string; showGoogle?: boolean; mobileMode?: "optional" | "required" | "hidden"; shopTypes?: ShopTypeOption[]; proTypes?: ProTypeOption[]; sponsor?: string; joinProducts?: JoinChoice[]; product?: string; prefill?: Record<string, string | undefined> }) {
  const [state, action, pending] = useActionState(signupAction, undefined);
  const f = state?.fields ?? prefill ?? {};
  const [position, setPosition] = useState(f.position === "right" ? "right" : "left");
  const [proType, setProType] = useState(String(f.typeKey ?? proTypes[0]?.key ?? ""));
  const [productId, setProductId] = useState(String(f.productId ?? product ?? ""));
  return (
    <div className="space-y-4">
      {showGoogle && <GoogleButton as={role} next={next} label="Sign up with Google" />}
      {showGoogle && <OrDivider />}
      <form action={action} className="space-y-4" onSubmit={role === "network" ? markNewMemberSignup : undefined}>
        <input type="hidden" name="as" value={role} />
        <input type="hidden" name="next" value={next ?? ""} />
        <FormError message={state?.error} />
        <Field label="Your full name" htmlFor="su-name">
          <Input id="su-name" name="name" required autoComplete="name" defaultValue={f.name} placeholder="Aarav Sharma" />
        </Field>

        {role === "vendor" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Business name" htmlFor="su-shop">
              <Input id="su-shop" name="shopName" required defaultValue={f.shopName} placeholder="Sharma Traders" />
            </Field>
            <Field label="What do you sell?" htmlFor="su-type">
              <Select id="su-type" name="shopTypeId" defaultValue={f.shopTypeId} disabled={!shopTypes.length}>
                {shopTypes.length ? shopTypes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>) : <option>Categories coming soon</option>}
              </Select>
            </Field>
          </div>
        )}
        {role === "entrepreneur" && (
          <Field label="Business or idea name (optional)" htmlFor="su-biz">
            <Input id="su-biz" name="businessName" defaultValue={f.businessName} placeholder="Halo Decor" />
          </Field>
        )}
        {role === "retailer" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Shop name (optional)" htmlFor="su-company">
              <Input id="su-company" name="companyName" defaultValue={f.companyName} placeholder="Riya's Boutique" />
            </Field>
            <Field label="You are a…" htmlFor="su-btype">
              <Select id="su-btype" name="businessType" defaultValue={f.businessType ?? "retailer"}>
                {[
                  ["retailer", "Retailer"],
                  ["manufacturer", "Manufacturer"],
                  ["wholesaler", "Wholesaler"],
                  ["distributor", "Distributor"],
                  ["importer", "Importer"],
                  ["exporter", "Exporter"],
                  ["other", "Something else"],
                ].map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </Select>
            </Field>
          </div>
        )}
        {role === "pro" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="You are a…" htmlFor="su-ptype">
              <Select id="su-ptype" name="typeKey" value={proType} onChange={(e) => setProType(e.target.value)} disabled={!proTypes.length}>
                {proTypes.length ? proTypes.map((t) => <option key={t.key} value={t.key}>{t.label}</option>) : <option>Categories coming soon</option>}
              </Select>
            </Field>
            <Field label="Firm or practice name (optional)" htmlFor="su-pbiz">
              <Input id="su-pbiz" name="businessName" defaultValue={f.businessName} placeholder="Mehta & Associates" />
            </Field>
            <Field label={proTypes.find((t) => t.key === proType)?.registrationLabel ?? "Registration number"} htmlFor="su-preg" hint="We check it before you go live.">
              <Input id="su-preg" name="registrationNo" defaultValue={f.registrationNo} placeholder="e.g. 123456" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="City" htmlFor="su-pcity">
                <Input id="su-pcity" name="city" required defaultValue={f.city} placeholder="Pune" />
              </Field>
              <Field label="State" htmlFor="su-pstate">
                <Input id="su-pstate" name="state" required defaultValue={f.state} placeholder="Maharashtra" />
              </Field>
            </div>
          </div>
        )}
        {role === "franchise" && (
          <Field label="Franchise you want to open" htmlFor="su-fname">
            <Input id="su-fname" name="franchiseName" required defaultValue={f.franchiseName} placeholder="Sky Mart — Indiranagar" />
          </Field>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Email" htmlFor="su-email">
            <Input id="su-email" name="email" type="email" required autoComplete="email" defaultValue={f.email} placeholder="you@example.com" />
          </Field>
          {!(role === "customer" && mobileMode === "hidden") && (
            <Field label={role === "customer" && mobileMode !== "required" ? "Mobile (optional)" : "Mobile"} htmlFor="su-mobile">
              <Input id="su-mobile" name="mobile" type="tel" required={role !== "customer" || mobileMode === "required"} autoComplete="tel" defaultValue={f.mobile} placeholder="98xxxxxxxx" />
            </Field>
          )}
        </div>

        {role === "franchise" && (
          <div className="grid grid-cols-3 gap-3">
            <Field label="City" htmlFor="su-city">
              <Input id="su-city" name="city" required defaultValue={f.city} placeholder="Pune" />
            </Field>
            <Field label="State" htmlFor="su-state">
              <Input id="su-state" name="state" required defaultValue={f.state} placeholder="Maharashtra" />
            </Field>
            <Field label="Pincode" htmlFor="su-pin">
              <Input id="su-pin" name="pincode" required inputMode="numeric" maxLength={6} defaultValue={f.pincode} placeholder="411045" />
            </Field>
          </div>
        )}
        {(role === "retailer" || role === "network") && (
          <Field label="City (optional)" htmlFor="su-city2">
            <Input id="su-city2" name="city" defaultValue={f.city} placeholder="Jaipur" />
          </Field>
        )}
        {role === "network" && (
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <Field label="Referral (sponsor) ID" htmlFor="su-sponsor" hint="The member ID of the person who invited you — every member joins through a sponsor.">
              <Input id="su-sponsor" name="sponsor" defaultValue={f.sponsor ?? sponsor} placeholder="MNET25" />
            </Field>
            <fieldset>
              <legend className="mb-1.5 text-[13px] font-semibold text-ink">Join on</legend>
              <input type="hidden" name="position" value={position} />
              <div className="grid h-11 grid-cols-2 rounded-xl bg-mist p-1">
                {(["left", "right"] as const).map((p) => (
                  <button key={p} type="button" onClick={() => setPosition(p)} className={cn("rounded-lg px-4 text-[13px] font-semibold capitalize transition", position === p ? "bg-white text-ink shadow-card" : "text-muted")}>
                    {p}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>
        )}

        {role === "network" && joinProducts.length > 0 && (
          <fieldset>
            <legend className="mb-1.5 text-[13px] font-semibold text-ink">Join with a product</legend>
            <input type="hidden" name="productId" value={productId} />
            <div className="grid gap-2 sm:grid-cols-2">
              {joinProducts.map((p) => (
                <button key={p.id} type="button" onClick={() => setProductId(String(p.id))} aria-pressed={productId === String(p.id)}
                  className={cn("flex items-center gap-3 rounded-2xl border p-2.5 text-left transition", productId === String(p.id) ? "border-brand bg-brand-50 ring-2 ring-brand/30" : "border-line hover:border-ink")}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.image} alt="" className="size-12 shrink-0 rounded-xl object-cover" />
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-semibold">{p.name}</span>
                    <span className="text-[12px] capitalize text-muted">{p.kind ?? "product"} · ₹{p.price.toLocaleString("en-IN")}</span>
                  </span>
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[12px] text-muted">You&apos;ll pay for it right after signing up — that&apos;s what puts you in the network.</p>
          </fieldset>
        )}

        <Field label="Password" htmlFor="su-pass" hint="At least 8 characters.">
          <PasswordInput id="su-pass" autoComplete="new-password" placeholder="Choose a strong password" />
        </Field>
        <Button type="submit" size="lg" className="w-full" disabled={pending || (role === "vendor" && !shopTypes.length) || (role === "pro" && !proTypes.length)} arrow>
          {pending ? "Creating your account…" : role === "franchise" || role === "pro" ? "Send my application" : "Create my account"}
        </Button>
        {role === "vendor" && !shopTypes.length && (
          <p className="text-center text-[12.5px] text-muted">
            B2B sign-up opens once our team adds seller categories. <Link href="/support" className="font-semibold text-brand">Talk to us</Link> and we'll set you up today.
          </p>
        )}
        <p className="text-center text-[12px] text-faint">By continuing you agree to Sky Brand's terms and privacy policy.</p>
      </form>
      {role === "entrepreneur" && (
        <Link href="/start" className="flex items-center justify-between rounded-2xl border border-brand/20 bg-brand-50 px-4 py-3 text-[13.5px] font-semibold text-brand-700 transition hover:border-brand">
          Prefer the guided way? Build your brand step by step <span aria-hidden>→</span>
        </Link>
      )}
      <p className="text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href={`/login?as=${role}${next ? `&next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-brand">
          Sign in
        </Link>
      </p>
    </div>
  );
}

export function ForgotForm({ role }: { role: PublicRole }) {
  const [state, action, pending] = useActionState(forgotPasswordAction, undefined);
  if (state?.ok) {
    return (
      <div className="rounded-2xl border border-line bg-mist/60 p-6 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-brand text-white shadow-glow">
          <MailCheck className="size-6" />
        </span>
        <p className="mt-4 font-display text-xl font-bold">Check your inbox</p>
        <p className="mt-1.5 text-[14px] text-muted">{state.message}</p>
        <Link href={`/login?as=${role}`} className="mt-5 inline-block text-sm font-semibold text-brand">
          Back to sign in
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="as" value={role} />
      <FormError message={state?.error} />
      <Field label="Email you signed up with" htmlFor="fp-email">
        <Input id="fp-email" name="email" type="email" required autoComplete="email" defaultValue={state?.fields?.email} placeholder="you@example.com" />
      </Field>
      <Button type="submit" size="lg" className="w-full" disabled={pending} arrow>
        {pending ? "Sending…" : "Email me a reset link"}
      </Button>
      <p className="text-center text-sm text-muted">
        Remembered it? <Link href={`/login?as=${role}`} className="font-semibold text-brand">Sign in</Link>
      </p>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPasswordAction, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <FormError message={state?.error} />
      <Field label="New password" htmlFor="rp-pass" hint="At least 8 characters.">
        <PasswordInput id="rp-pass" autoComplete="new-password" placeholder="Choose a strong password" />
      </Field>
      <Field label="Type it again" htmlFor="rp-confirm">
        <PasswordInput id="rp-confirm" name="confirm" autoComplete="new-password" placeholder="Same password" />
      </Field>
      <Button type="submit" size="lg" className="w-full" disabled={pending} arrow>
        <KeyRound className="size-4" /> {pending ? "Saving…" : "Save and sign me in"}
      </Button>
    </form>
  );
}
