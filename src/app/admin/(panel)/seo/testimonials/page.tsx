import type { Metadata } from "next";
import { requirePermission } from "@/features/admin/access";
import { getRatingOverview, listAllTestimonials } from "@/features/business/testimonials";
import { deleteTestimonialAction, saveRatingMinAction, saveTestimonialAction, setTestimonialStatusAction } from "@/features/business/actions";
import { Box, Btn, F, inputCls } from "@/features/seo/components/AdminBits";

export const metadata: Metadata = { title: "Testimonials" };

const PLACES = [["home", "Home"], ["you", "YOU (entrepreneurs)"], ["business", "Business pages"], ["store", "Stores"]] as const;

// Admin → SEO & content → Testimonials: real, consented customer quotes only. Nothing here is invented, and nothing is shown without consent.
export default async function TestimonialsPage() {
  await requirePermission("seo", "view");
  const [rows, overview] = await Promise.all([listAllTestimonials(), getRatingOverview()]);
  return (
    <>
      <Box title="Overall rating (computed, not typed)">
        <p className="text-[14px]">
          {overview.count === 0 ? "No real reviews yet." : <>Average <b>{overview.avg.toFixed(1)}</b> from <b>{overview.count}</b> real reviews and rated testimonials.</>}{" "}
          <span className={overview.show ? "text-ok" : "text-muted"}>{overview.show ? "Shown to visitors." : `Hidden until ${overview.min} reviews, so one opinion never looks like a trend.`}</span>
        </p>
        <form action={saveRatingMinAction} className="mt-3 flex items-end gap-2">
          <F label="Minimum reviews before the rating is shown"><input name="min" type="number" min={3} max={1000} defaultValue={overview.min} className={inputCls} /></F>
          <Btn tone="line">Save</Btn>
        </form>
      </Box>
      <Box title="Add a testimonial">
        <p className="mb-3 text-[13px] text-muted">Only add words a real customer gave you and agreed we may publish. To promote a real product review instead, enter its review id: the text and stars come from the review itself.</p>
        <TestimonialForm />
      </Box>
      <Box title={`${rows.length} testimonials`}>
        {rows.length === 0 ? <p className="text-[13px] text-muted">None yet. Visitors see no testimonials section until you publish one.</p> : (
          <ul className="divide-y divide-line">
            {rows.map((t) => (
              <li key={t.id} className="py-3 text-[14px]">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 max-w-2xl">
                    <p className="font-semibold">{t.name} <span className="font-normal text-muted">· {[t.role_title, t.company, t.city].filter(Boolean).join(", ")}</span></p>
                    <p className="mt-1 text-muted">“{t.quote}”</p>
                    <p className="mt-1 text-[12px] text-muted">{t.rating ? `${t.rating}★ · ` : ""}{t.source === "review" ? `from review #${t.review_ref_id} · ` : ""}consent {t.consent_at ?? "?"}{t.consent_note ? ` (${t.consent_note})` : ""} · shows on {t.show_on}{t.business_slug ? ` · ${t.business_slug}` : ""}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-mist px-2 py-0.5 text-[11px] font-bold uppercase">{t.status}</span>
                    <form action={setTestimonialStatusAction} className="flex gap-1"><input type="hidden" name="id" value={t.id} /><select name="status" defaultValue={t.status} className="rounded-lg border border-line px-2 py-1 text-[12px]">{["draft", "published", "hidden"].map((s) => <option key={s}>{s}</option>)}</select><Btn tone="line">Set</Btn></form>
                    <form action={deleteTestimonialAction}><input type="hidden" name="id" value={t.id} /><Btn tone="line">Delete</Btn></form>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Box>
    </>
  );
}

function TestimonialForm() {
  return (
    <form action={saveTestimonialAction} className="grid gap-3 md:grid-cols-2">
      <F label="Name"><input name="name" required minLength={2} className={inputCls} /></F>
      <F label="Role / title (optional)"><input name="role_title" className={inputCls} /></F>
      <F label="Company (optional)"><input name="company" className={inputCls} /></F>
      <F label="City (optional)"><input name="city" className={inputCls} /></F>
      <F label="Quote" className="md:col-span-2"><textarea name="quote" rows={3} minLength={10} maxLength={1200} className={inputCls} placeholder="Their words, exactly as they gave them" /></F>
      <F label="Stars (optional, 1-5)"><input name="rating" type="number" min={1} max={5} className={inputCls} /></F>
      <F label="Real review id (optional; fills quote and stars from product_reviews)"><input name="review_ref_id" type="number" min={1} className={inputCls} /></F>
      <F label="Photo path (only with their permission)"><input name="photo" className={inputCls} /></F>
      <F label="Business-type slug (optional, e.g. cloud-kitchen)"><input name="business_slug" className={inputCls} /></F>
      <F label="Who is it from"><select name="audience" className={inputCls}>{["any", "entrepreneur", "seller", "buyer", "b2b", "partner"].map((a) => <option key={a}>{a}</option>)}</select></F>
      <F label="Sort order"><input name="sort_order" type="number" defaultValue={0} className={inputCls} /></F>
      <fieldset className="md:col-span-2"><legend className="mb-1 text-[12px] font-semibold">Show on</legend>
        <div className="flex flex-wrap gap-4 text-[13px]">{PLACES.map(([k, l]) => <label key={k} className="flex items-center gap-1.5"><input type="checkbox" name="show_on" value={k} defaultChecked={k !== "store"} /> {l}</label>)}</div>
      </fieldset>
      <div className="grid gap-3 rounded-2xl border border-line bg-mist p-3 md:col-span-2 md:grid-cols-[auto_1fr_1fr]">
        <label className="flex items-center gap-2 text-[13px] font-semibold"><input type="checkbox" name="consent_given" value="1" required /> The person gave consent to publish this</label>
        <F label="Date of consent"><input name="consent_at" type="date" required className={inputCls} /></F>
        <F label="How (email date, form id …)"><input name="consent_note" className={inputCls} /></F>
      </div>
      <F label="Status"><select name="status" defaultValue="draft" className={inputCls}><option>draft</option><option>published</option><option>hidden</option></select></F>
      <div className="flex items-end"><Btn>Save testimonial</Btn></div>
    </form>
  );
}
