// Influencer programme constants. Pure (safe in server and client code). Reference lists also live in
// sky_influencer_options (seed 093) — admin can rename labels there; these arrays are the fallback + the code-side source of slugs.
import { AtSign, Briefcase, Camera, MessageCircle, Music2, PlayCircle, Users, type LucideIcon } from "lucide-react";

export type Option = { slug: string; label: string };

export const PLATFORMS = [
  { slug: "instagram", label: "Instagram", short: "IG", color: "#E1306C", icon: Camera },
  { slug: "youtube", label: "YouTube", short: "YT", color: "#FF0000", icon: PlayCircle },
  { slug: "facebook", label: "Facebook", short: "FB", color: "#1877F2", icon: Users },
  { slug: "x", label: "X (Twitter)", short: "X", color: "#111827", icon: AtSign },
  { slug: "linkedin", label: "LinkedIn", short: "in", color: "#0A66C2", icon: Briefcase },
  { slug: "moj", label: "Moj", short: "Moj", color: "#F97316", icon: Music2 },
  { slug: "sharechat", label: "ShareChat", short: "SC", color: "#F59E0B", icon: MessageCircle },
] as const satisfies readonly { slug: string; label: string; short: string; color: string; icon: LucideIcon }[];
export const PLATFORM_SLUGS = PLATFORMS.map((p) => p.slug) as [string, ...string[]];
export const platformMeta = (slug: string) => PLATFORMS.find((p) => p.slug === slug);

export const DELIVERABLES: Option[] = [
  { slug: "reel", label: "Instagram Reel" },
  { slug: "short", label: "YouTube Short" },
  { slug: "video", label: "Long video" },
  { slug: "story", label: "Story set" },
  { slug: "post", label: "Photo post" },
  { slug: "live", label: "Live session" },
];
export const DELIVERABLE_SLUGS = DELIVERABLES.map((d) => d.slug) as [string, ...string[]];
export const deliverableLabel = (s: string) => DELIVERABLES.find((d) => d.slug === s)?.label ?? s;

export const NICHES: Option[] = [
  ["fashion", "Fashion & style"], ["beauty", "Beauty & skincare"], ["food", "Food & cooking"], ["travel", "Travel"], ["fitness", "Fitness & wellness"],
  ["tech", "Tech & gadgets"], ["home", "Home & decor"], ["parenting", "Parenting & family"], ["finance", "Finance & investing"], ["business", "Business & startups"],
  ["education", "Education & careers"], ["comedy", "Comedy & entertainment"], ["gaming", "Gaming"], ["auto", "Auto & EV"], ["agri", "Agriculture & farming"], ["lifestyle", "Lifestyle"],
].map(([slug, label]) => ({ slug: slug!, label: label! }));
export const nicheLabel = (s: string) => NICHES.find((n) => n.slug === s)?.label ?? s;

export const LANGUAGES: Option[] = [
  ["english", "English"], ["hindi", "Hindi"], ["tamil", "Tamil"], ["telugu", "Telugu"], ["kannada", "Kannada"], ["malayalam", "Malayalam"],
  ["marathi", "Marathi"], ["bengali", "Bengali"], ["gujarati", "Gujarati"], ["punjabi", "Punjabi"], ["odia", "Odia"], ["urdu", "Urdu"],
].map(([slug, label]) => ({ slug: slug!, label: label! }));
export const languageLabel = (s: string) => LANGUAGES.find((n) => n.slug === s)?.label ?? s;

export const BANDS: (Option & { min: number; max: number })[] = [
  { slug: "nano", label: "Nano · under 10K", min: 0, max: 10_000 },
  { slug: "micro", label: "Micro · 10K–50K", min: 10_000, max: 50_000 },
  { slug: "mid", label: "Mid · 50K–250K", min: 50_000, max: 250_000 },
  { slug: "macro", label: "Macro · 250K–1M", min: 250_000, max: 1_000_000 },
  { slug: "mega", label: "Mega · 1M+", min: 1_000_000, max: Infinity },
];
export const bandFor = (followers: number) => BANDS.find((b) => followers >= b.min && followers < b.max)?.slug ?? "nano";
export const bandLabel = (s: string) => BANDS.find((b) => b.slug === s)?.label ?? s;

export const GOALS: Option[] = [
  { slug: "awareness", label: "Get my brand known" },
  { slug: "sales", label: "Drive sales" },
  { slug: "leads", label: "Collect leads" },
  { slug: "launch", label: "Launch a product" },
  { slug: "content", label: "Fresh content for my page" },
];
export const goalLabel = (s: string) => GOALS.find((g) => g.slug === s)?.label ?? s;

export const RIGHTS: Option[] = [
  { slug: "organic", label: "Creator posts on their own page only" },
  { slug: "ads_30", label: "Brand may run it as ads for 30 days" },
  { slug: "ads_90", label: "Brand may run it as ads for 90 days" },
  { slug: "perpetual", label: "Brand may reuse it anywhere, forever" },
];
export const rightsLabel = (s: string) => RIGHTS.find((g) => g.slug === s)?.label ?? s;

export const PAY_MODELS = [
  { slug: "fixed", label: "Fixed fee" },
  { slug: "per_sale", label: "Commission per sale" },
  { slug: "per_lead", label: "Fee per lead" },
  { slug: "hybrid", label: "Fixed fee + commission" },
] as const;
export const payModelLabel = (s: string) => PAY_MODELS.find((g) => g.slug === s)?.label ?? s;

export type EngagementStatus = "invited" | "quoted" | "accepted" | "in_review" | "revision" | "approved" | "completed" | "declined" | "cancelled";
export const STATUS: Record<EngagementStatus, { label: string; tone: "brand" | "warn" | "ok" | "muted" | "sale"; creator: string; brand: string }> = {
  invited: { label: "Invited", tone: "warn", creator: "New brief — reply to accept, quote or decline", brand: "Waiting for the creator to reply" },
  quoted: { label: "Quote received", tone: "brand", creator: "Waiting for the brand to accept your quote", brand: "Review the quote and hire" },
  accepted: { label: "Hired", tone: "brand", creator: "You're in — make the video and upload it", brand: "Creator is working on it" },
  in_review: { label: "In review", tone: "warn", creator: "The brand is reviewing your upload", brand: "Review the deliverable" },
  revision: { label: "Changes asked", tone: "warn", creator: "The brand asked for changes", brand: "Waiting for the creator's update" },
  approved: { label: "Approved", tone: "ok", creator: "Approved — payout is being released", brand: "Approved — Sky releases the payout" },
  completed: { label: "Paid out", tone: "ok", creator: "Paid out", brand: "Completed" },
  declined: { label: "Declined", tone: "muted", creator: "You declined", brand: "Creator declined" },
  cancelled: { label: "Cancelled", tone: "muted", creator: "Cancelled", brand: "Cancelled" },
};

export const FOLLOWER_FIELDS = 7;
export const MAX_SAMPLES = 4;

/** Disclosure text every brief carries. Creators must add it to the post (Advertising Standards Council of India + CCPA guidelines). */
export const DISCLOSURE = "Add a clear disclosure at the start of the post or video — #ad or #paidpartnership — so viewers know it is a paid collaboration.";

export const BRIEF_TEMPLATE = `About us: (two lines on what you sell and who buys it)

What the video should show:
- the product in use, in the first 3 seconds
- one honest thing the creator likes about it
- the price or offer, and where to buy (link in bio / caption)

Must include: #ad or #paidpartnership at the start of the caption (required by advertising rules).
Please avoid: health or income claims we haven't approved, and competitor names.
Format: vertical 9:16, 20–40 seconds, with captions.`;

export const MASK = (s: string) => (s.length <= 4 ? "••••" : `${"•".repeat(Math.max(4, s.length - 4))}${s.slice(-4)}`);
export const csv = (s: string | null | undefined) => (s ? s.split(",").map((x) => x.trim()).filter(Boolean) : []);

export const RESERVED_SLUGS = new Set(["apply", "guidelines", "go", "new", "search"]);
export type CreatorRole = "customer" | "entrepreneur" | "vendor" | "retailer" | "network" | "franchise";
export const CREATOR_ROLES: CreatorRole[] = ["customer", "entrepreneur", "vendor", "retailer", "network", "franchise"];
export type BrandRole = "entrepreneur" | "vendor" | "retailer";
