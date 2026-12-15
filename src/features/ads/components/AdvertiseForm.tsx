"use client";

import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { Field, Input, Select, Textarea } from "@/components/ui/Form";
import { advertiseEnquiryAction } from "../portal-actions";

/** Public "tell us what you want to advertise" form on /advertise. */
export function AdvertiseForm() {
  return (
    <ActionForm action={advertiseEnquiryAction} resetOnSuccess className="grid gap-4 sm:grid-cols-2">
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <Field label="Your name"><Input name="name" required maxLength={120} autoComplete="name" /></Field>
      <Field label="Business or brand"><Input name="business" maxLength={160} autoComplete="organization" /></Field>
      <Field label="E-mail"><Input name="email" type="email" required maxLength={160} autoComplete="email" /></Field>
      <Field label="Phone (optional)"><Input name="phone" type="tel" maxLength={30} autoComplete="tel" /></Field>
      <Field label="City"><Input name="city" maxLength={80} autoComplete="address-level2" /></Field>
      <Field label="Monthly budget">
        <Select name="budget_band" defaultValue="">
          <option value="">Not sure yet</option>
          <option>Under ₹10,000</option>
          <option>₹10,000 – ₹50,000</option>
          <option>₹50,000 – ₹2,00,000</option>
          <option>Above ₹2,00,000</option>
        </Select>
      </Field>
      <Field label="What do you want from ads?" className="sm:col-span-2">
        <Select name="goal" defaultValue="awareness">
          <option value="awareness">Be seen by more people</option>
          <option value="traffic">More visits to my website or store</option>
          <option value="leads">New enquiries and customers</option>
          <option value="launch">Launch a product or event</option>
        </Select>
      </Field>
      <Field label="Anything else we should know?" className="sm:col-span-2"><Textarea name="message" maxLength={3000} placeholder="Tell us about your business and who you want to reach." /></Field>
      <div className="sm:col-span-2"><SubmitButton className="!h-11 !px-6 !text-[14px]">Talk to our advertising team</SubmitButton></div>
    </ActionForm>
  );
}
