"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Briefcase, Eye, EyeOff, ShoppingBag } from "lucide-react";
import { loginAction, signupAction } from "../actions";
import { Button } from "@/components/ui/Button";
import { Field, FormError, Input } from "@/components/ui/Form";
import { cn } from "@/lib/utils";

const GOOGLE_ERRORS: Record<string, string> = {
  google_not_configured: "Google sign-in isn't switched on yet. Use your email and password for now.",
  google_state: "Your Google sign-in expired. Please try again.",
  google_cancelled: "Google sign-in was cancelled.",
  google_token: "Google didn't accept the sign-in. Please try again.",
  google_profile: "We couldn't read your Google profile. Please try again.",
  google_email: "Your Google email isn't verified yet.",
};

export function GoogleButton({ as, next, label = "Continue with Google" }: { as: "shop" | "business"; next?: string; label?: string }) {
  const href = `/api/auth/google?as=${as}${next ? `&next=${encodeURIComponent(next)}` : ""}`;
  return (
    <a href={href} className="flex h-11 w-full items-center justify-center gap-3 rounded-full border border-line bg-white text-sm font-semibold text-ink transition hover:border-ink hover:shadow-card">
      <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
        <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.9 3.2 14.7 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z" />
      </svg>
      {label}
    </a>
  );
}

export function LoginForm({ initialAs, next, error }: { initialAs: "shop" | "business"; next?: string; error?: string }) {
  const [as, setAs] = useState(initialAs);
  const [state, action, pending] = useActionState(loginAction, undefined);
  const [show, setShow] = useState(false);
  return (
    <div>
      <div className="grid grid-cols-2 rounded-2xl bg-mist p-1" role="tablist" aria-label="Account type">
        {(
          [
            ["shop", "Shopping account", ShoppingBag],
            ["business", "Business account", Briefcase],
          ] as const
        ).map(([v, label, Icon]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={as === v}
            onClick={() => setAs(v)}
            className={cn("flex items-center justify-center gap-2 rounded-xl py-2.5 text-[13px] font-semibold transition", as === v ? "bg-white text-ink shadow-card" : "text-muted hover:text-ink")}
          >
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-4">
        <GoogleButton as={as} next={next} />
        <div className="flex items-center gap-3 text-[12px] text-faint">
          <span className="h-px flex-1 bg-line" /> or with email <span className="h-px flex-1 bg-line" />
        </div>
        <form action={action} className="space-y-4">
          <input type="hidden" name="as" value={as} />
          <input type="hidden" name="next" value={next ?? ""} />
          <FormError message={state?.error ?? (error ? GOOGLE_ERRORS[error] : undefined)} />
          <Field label="Email" htmlFor="login-email">
            <Input id="login-email" name="email" type="email" autoComplete="email" required defaultValue={state?.fields?.email} placeholder="you@example.com" />
          </Field>
          <Field label="Password" htmlFor="login-password">
            <div className="relative">
              <Input id="login-password" name="password" type={show ? "text" : "password"} autoComplete="current-password" required placeholder="••••••••" className="pr-11" />
              <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-faint hover:text-ink" aria-label={show ? "Hide password" : "Show password"}>
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={pending} arrow>
            {pending ? "Signing in…" : as === "business" ? "Open my Business Engine" : "Sign in"}
          </Button>
        </form>
        <p className="text-center text-sm text-muted">
          {as === "business" ? (
            <>
              New to Sky? <Link href="/start" className="font-semibold text-brand">Start your business — 3 months free</Link>
            </>
          ) : (
            <>
              New here? <Link href={`/signup${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-brand">Create a shopping account</Link>
            </>
          )}
        </p>
      </div>
    </div>
  );
}

export function SignupForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signupAction, undefined);
  return (
    <div className="space-y-4">
      <GoogleButton as="shop" next={next} label="Sign up with Google" />
      <div className="flex items-center gap-3 text-[12px] text-faint">
        <span className="h-px flex-1 bg-line" /> or with email <span className="h-px flex-1 bg-line" />
      </div>
      <form action={action} className="space-y-4">
        <input type="hidden" name="next" value={next ?? ""} />
        <FormError message={state?.error} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="First name" htmlFor="su-first">
            <Input id="su-first" name="firstname" required autoComplete="given-name" defaultValue={state?.fields?.firstname} />
          </Field>
          <Field label="Last name" htmlFor="su-last">
            <Input id="su-last" name="lastname" autoComplete="family-name" defaultValue={state?.fields?.lastname} />
          </Field>
        </div>
        <Field label="Email" htmlFor="su-email">
          <Input id="su-email" name="email" type="email" required autoComplete="email" defaultValue={state?.fields?.email} />
        </Field>
        <Field label="Mobile (optional)" htmlFor="su-mobile" hint="For delivery updates on WhatsApp/SMS.">
          <Input id="su-mobile" name="contact" type="tel" autoComplete="tel" defaultValue={state?.fields?.contact} placeholder="98xxxxxxxx" />
        </Field>
        <Field label="Password" htmlFor="su-pass" hint="At least 8 characters.">
          <Input id="su-pass" name="password" type="password" required minLength={8} autoComplete="new-password" />
        </Field>
        <Button type="submit" size="lg" className="w-full" disabled={pending} arrow>
          {pending ? "Creating account…" : "Create account"}
        </Button>
      </form>
      <p className="text-center text-sm text-muted">
        Already have an account? <Link href="/login" className="font-semibold text-brand">Sign in</Link>
      </p>
    </div>
  );
}
