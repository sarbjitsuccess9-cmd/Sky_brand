"use client";

import { useActionState } from "react";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/Form";
import { saveBrandAction } from "./actions";
import { useActionToast, SubmitButton } from "../shared/client";
import { ImagePicker } from "../shared/ImagePicker";
import type { BrandProfile } from "./queries";

type Module = { module_key: string; name: string; category: string | null };

export function BrandForm({
  p,
  modules,
  legalTypes,
}: {
  p: BrandProfile;
  modules: Module[];
  legalTypes: { value: string; label: string; hint: string }[];
}) {
  const [state, action] = useActionState(saveBrandAction, undefined);
  useActionToast(state);
  const groups = modules.reduce<Record<string, Module[]>>((acc, m) => {
    const k = m.category ?? "other";
    (acc[k] ??= []).push(m);
    return acc;
  }, {});

  return (
    <form action={action} className="space-y-5">
      <FormError message={state?.error} />
      <Section title="Identity" body="How customers recognise you everywhere — storefront, invoices, marketplaces.">
        <div className="grid gap-5 md:grid-cols-[160px_1fr]">
          <ImagePicker name="logo" current={p.profile_image} label="Logo" hint="Square, 512px+" />
          <ImagePicker name="banner" current={p.banner_image} label="Cover image" aspect="aspect-[3/1]" hint="Wide photo used on your storefront and profile." />
        </div>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <Field label="Brand name" htmlFor="b-name">
            <Input id="b-name" name="business_name" defaultValue={p.business_name ?? ""} required />
          </Field>
          <Field label="Tagline" htmlFor="b-tag" hint="One line customers remember.">
            <Input id="b-tag" name="personal_message" defaultValue={p.personal_message ?? ""} placeholder="A quieter kind of light." />
          </Field>
          <Field label="Business type" htmlFor="b-legal">
            <Select id="b-legal" name="business_type" defaultValue={p.business_type ?? ""}>
              <option value="">Choose…</option>
              {legalTypes.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label} — {l.hint}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="What kind of business" htmlFor="b-cat">
            <Select id="b-cat" name="business_category" defaultValue={p.business_category ?? ""}>
              <option value="">Choose from 100+ types…</option>
              {Object.entries(groups).map(([g, ms]) => (
                <optgroup key={g} label={g[0]!.toUpperCase() + g.slice(1)}>
                  {ms.map((m) => (
                    <option key={m.module_key} value={m.module_key}>
                      {m.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </Field>
          <Field label="Speciality" htmlFor="b-sub" hint="e.g. Lighting & decor">
            <Input id="b-sub" name="business_subcategory" defaultValue={p.business_subcategory ?? ""} />
          </Field>
          <Field label="Industry" htmlFor="b-ind">
            <Input id="b-ind" name="industry_sector" defaultValue={p.industry_sector ?? ""} placeholder="retail, health, mobility…" />
          </Field>
        </div>
      </Section>

      <Section title="Your story" body="Shown on your storefront's 'Our story' section.">
        <div className="grid gap-4">
          <Field label="What your business does" htmlFor="b-desc">
            <Textarea id="b-desc" name="business_description" defaultValue={p.business_description ?? ""} rows={4} placeholder="Who you serve, what you make, why it's different." />
          </Field>
          <Field label="Milestones & achievements" htmlFor="b-ach" hint="Awards, press, numbers you're proud of.">
            <Textarea id="b-ach" name="business_achievements" defaultValue={p.business_achievements ?? ""} rows={3} />
          </Field>
        </div>
      </Section>

      <Section title="Where you operate">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Address" htmlFor="b-addr" className="md:col-span-2">
            <Input id="b-addr" name="business_address" defaultValue={p.business_address ?? ""} />
          </Field>
          <Field label="City" htmlFor="b-city">
            <Input id="b-city" name="business_city" defaultValue={p.business_city ?? ""} />
          </Field>
          <Field label="State" htmlFor="b-state">
            <Input id="b-state" name="business_state" defaultValue={p.business_state ?? ""} />
          </Field>
          <Field label="PIN code" htmlFor="b-pin">
            <Input id="b-pin" name="business_pincode" defaultValue={p.business_pincode ?? ""} inputMode="numeric" />
          </Field>
          <Field label="Country" htmlFor="b-country">
            <Input id="b-country" name="business_country" defaultValue={p.business_country ?? "India"} />
          </Field>
        </div>
      </Section>

      <Section title="Size of the business" body="Helps your advisor suggest the right plan, loans and registrations.">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Years in business" htmlFor="b-years">
            <Input id="b-years" name="years_in_business" inputMode="numeric" defaultValue={p.years_in_business ?? ""} />
          </Field>
          <Field label="Team size" htmlFor="b-emp">
            <Input id="b-emp" name="employee_count" inputMode="numeric" defaultValue={p.employee_count ?? ""} />
          </Field>
          <Field label="Yearly turnover (₹)" htmlFor="b-turn">
            <Input id="b-turn" name="annual_turnover" inputMode="numeric" defaultValue={p.annual_turnover ?? ""} />
          </Field>
        </div>
      </Section>

      <Section title="Online presence">
        <div className="grid gap-4 md:grid-cols-2">
          {(
            [
              ["website_url", "Website", "yourbrand.com"],
              ["instagram_url", "Instagram", "instagram.com/yourbrand"],
              ["facebook_url", "Facebook", "facebook.com/yourbrand"],
              ["linkedin_url", "LinkedIn", "linkedin.com/company/yourbrand"],
              ["youtube_url", "YouTube", "youtube.com/@yourbrand"],
              ["twitter_url", "X / Twitter", "x.com/yourbrand"],
            ] as const
          ).map(([k, label, ph]) => (
            <Field key={k} label={label} htmlFor={`b-${k}`}>
              <Input id={`b-${k}`} name={k} defaultValue={(p[k] as string | null) ?? ""} placeholder={ph} />
            </Field>
          ))}
        </div>
      </Section>

      <div className="sticky bottom-20 z-10 flex justify-end lg:bottom-4">
        <div className="rounded-full bg-white/90 p-1.5 shadow-lift backdrop-blur">
          <SubmitButton size="lg" arrow>
            Save brand profile
          </SubmitButton>
        </div>
      </div>
    </form>
  );
}

function Section({ title, body, children }: { title: string; body?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
      <h2 className="font-display text-[17px] font-bold tracking-tight">{title}</h2>
      {body && <p className="mt-0.5 text-[13px] text-muted">{body}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}
