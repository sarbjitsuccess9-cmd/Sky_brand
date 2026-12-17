import "server-only";
import { env } from "@/lib/env";
import type { JobRow } from "./core";
import type { JobCard } from "./types";

const EMP: Record<string, string> = { job: "FULL_TIME", internship: "INTERN", freelance: "CONTRACTOR", gig: "TEMPORARY", contract: "CONTRACTOR" };
const UNIT: Record<string, string> = { hour: "HOUR", day: "DAY", month: "MONTH", year: "YEAR" };
const stripHtml = (s: string) => s.replace(/[<>]/g, "");

/** schema.org JobPosting. Real vacancies only: the open "talent pool" application is not a vacancy, so it gets none. */
export function jobPostingLd(j: JobRow): Record<string, unknown> | null {
  if (j.category === "talent-pool" || j.status !== "open") return null;
  const posted = (j.posted_at ?? j.created_at).replace(" ", "T");
  const valid = j.apply_by ? `${j.apply_by}T23:59:59+05:30` : new Date(new Date(posted).getTime() + 60 * 86_400_000).toISOString();
  const ld: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: j.title,
    description: stripHtml([j.description, j.requirements ? `Requirements: ${j.requirements}` : "", j.perks ? `Perks: ${j.perks}` : ""].filter(Boolean).join("\n\n")).replace(/\n/g, "<br>"),
    datePosted: new Date(posted).toISOString(),
    validThrough: valid,
    employmentType: EMP[j.kind] ?? "OTHER",
    directApply: true,
    identifier: { "@type": "PropertyValue", name: "Sky Brand", value: String(j.id) },
    hiringOrganization: { "@type": "Organization", name: j.company_name, ...(j.owner_kind === "sky" ? { sameAs: env.appUrl } : {}), ...(j.company_logo ? { logo: j.company_logo.startsWith("http") ? j.company_logo : `${env.appUrl}${j.company_logo}` } : {}) },
    url: `${env.appUrl}/opportunities/${j.slug}`,
  };
  if (j.skills) ld.skills = j.skills;
  if (j.experience_min > 0) ld.experienceRequirements = { "@type": "OccupationalExperienceRequirements", monthsOfExperience: j.experience_min * 12 };
  if (j.location_mode === "remote") {
    ld.jobLocationType = "TELECOMMUTE";
    ld.applicantLocationRequirements = { "@type": "Country", name: "IN" };
  } else {
    ld.jobLocation = { "@type": "Place", address: { "@type": "PostalAddress", addressLocality: j.city ?? undefined, addressRegion: j.state ?? undefined, addressCountry: j.country_code } };
    if (j.location_mode === "hybrid") ld.jobLocationType = undefined;
  }
  if (j.show_pay && UNIT[j.pay_period] && (j.pay_min || j.pay_max)) {
    ld.baseSalary = { "@type": "MonetaryAmount", currency: "INR", value: { "@type": "QuantitativeValue", ...(j.pay_min ? { minValue: Number(j.pay_min) } : {}), ...(j.pay_max ? { maxValue: Number(j.pay_max) } : {}), unitText: UNIT[j.pay_period] } };
  }
  return ld;
}

export function listLd(jobs: JobCard[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Jobs, internships and freelance work on Sky Brand",
    url: `${env.appUrl}/opportunities`,
    mainEntity: { "@type": "ItemList", itemListElement: jobs.filter((j) => j.category !== "talent-pool").slice(0, 25).map((j, i) => ({ "@type": "ListItem", position: i + 1, url: `${env.appUrl}/opportunities/${j.slug}`, name: `${j.title} at ${j.company_name}` })) },
  };
}
export const ldScript = (ld: Record<string, unknown>) => ({ __html: JSON.stringify(ld).replace(/</g, "\\u003c") });
