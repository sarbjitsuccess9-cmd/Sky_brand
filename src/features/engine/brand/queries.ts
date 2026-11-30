import "server-only";
import { one } from "@/lib/db";

export type BrandProfile = {
  id: number;
  name: string;
  email: string;
  mobile: string;
  profile_image: string | null;
  banner_image: string | null;
  business_name: string | null;
  business_type: string | null;
  business_category: string | null;
  business_subcategory: string | null;
  business_description: string | null;
  industry_sector: string | null;
  years_in_business: number | null;
  annual_turnover: number | null;
  employee_count: number | null;
  business_address: string | null;
  business_city: string | null;
  business_state: string | null;
  business_pincode: string | null;
  business_country: string | null;
  website_url: string | null;
  linkedin_url: string | null;
  facebook_url: string | null;
  instagram_url: string | null;
  twitter_url: string | null;
  youtube_url: string | null;
  personal_message: string | null;
  business_achievements: string | null;
  gstin: string | null;
  pan_number: string | null;
  aadhaar_number: string | null;
  gst_certificate_image: string | null;
  pan_image: string | null;
  aadhaar_image: string | null;
  is_verified: number;
  profile_completion_percentage: number;
};

export async function getBrandProfile(uid: number) {
  return one<BrandProfile>(
    `SELECT id, name, email, mobile, profile_image, banner_image, business_name, business_type, business_category, business_subcategory,
            business_description, industry_sector, years_in_business, annual_turnover, employee_count, business_address, business_city,
            business_state, business_pincode, business_country, website_url, linkedin_url, facebook_url, instagram_url, twitter_url,
            youtube_url, personal_message, business_achievements, gstin, pan_number, aadhaar_number, gst_certificate_image, pan_image,
            aadhaar_image, is_verified, profile_completion_percentage
     FROM eb_vendor_list WHERE id = ?`,
    [uid],
  );
}

const SCORED: (keyof BrandProfile)[] = [
  "business_name",
  "profile_image",
  "banner_image",
  "business_type",
  "business_category",
  "business_description",
  "business_address",
  "business_city",
  "business_state",
  "business_pincode",
  "mobile",
  "personal_message",
  "gstin",
  "pan_number",
  "instagram_url",
];

/** % of the key profile fields that are filled in. Stored in eb_vendor_list.profile_completion_percentage. */
export function completion(p: Partial<BrandProfile>): number {
  const filled = SCORED.filter((k) => {
    const v = p[k];
    return v !== null && v !== undefined && String(v).trim() !== "";
  }).length;
  return Math.round((filled / SCORED.length) * 100);
}

export const LEGAL_TYPES: { value: string; label: string; hint: string }[] = [
  { value: "sole_proprietorship", label: "Sole proprietorship", hint: "Just you — fastest to start" },
  { value: "partnership", label: "Partnership", hint: "Two or more partners" },
  { value: "llp", label: "LLP", hint: "Partners with limited liability" },
  { value: "pvt_ltd", label: "Private Limited", hint: "Best for raising investment" },
  { value: "opc", label: "One Person Company", hint: "Company with a single owner" },
  { value: "public_ltd", label: "Public Limited", hint: "Large, listed companies" },
  { value: "other", label: "Other / not sure yet", hint: "We'll help you decide" },
];
