import "server-only";
import type { Metadata } from "next";
import { truncate } from "./site";

export type MetaInput = {
  title: string;
  description: string;
  /** Canonical path, e.g. "/blog/how-to-get-udyam" (no query string — filtered duplicates canonicalise to the clean URL). */
  path: string;
  /** Absolute or site-relative image. Defaults to a generated card from /og. */
  image?: string | null;
  type?: "website" | "article" | "video.other" | "profile";
  noindex?: boolean;
  keywords?: string[] | string | null;
  publishedTime?: string;
  modifiedTime?: string;
  prev?: string;
  next?: string;
  /** Use the title as-is (no " · Sky Brand" suffix). */
  absoluteTitle?: boolean;
  /** hreflang alternates, e.g. { "hi-IN": "/hi/blog/x" } — only emitted when a site actually has more than one language. */
  languages?: Record<string, string>;
  /** Kicker line on the generated social card. */
  kicker?: string;
};

export const ogCard = (title: string, kicker = "Sky Brand") => `/og?title=${encodeURIComponent(truncate(title, 90))}&kicker=${encodeURIComponent(truncate(kicker, 40))}`;

/** One helper for every page's <head>: canonical, Open Graph, Twitter card, robots, pagination, hreflang. */
export function buildMetadata(i: MetaInput): Metadata {
  const description = truncate(i.description, 160);
  const image = i.image || ogCard(i.title, i.kicker);
  const keywords = Array.isArray(i.keywords) ? i.keywords.join(", ") : i.keywords || undefined;
  const m: Metadata = {
    title: i.absoluteTitle ? { absolute: i.title } : i.title,
    description,
    keywords,
    alternates: { canonical: i.path, ...(i.languages ? { languages: i.languages } : {}) },
    openGraph: {
      title: i.title,
      description,
      url: i.path,
      siteName: "Sky Brand",
      locale: "en_IN",
      type: i.type === "video.other" ? "video.other" : i.type === "article" ? "article" : "website",
      images: [{ url: image, width: 1200, height: 630, alt: i.title }],
      ...(i.type === "article" ? { publishedTime: i.publishedTime, modifiedTime: i.modifiedTime } : {}),
    },
    twitter: { card: "summary_large_image", title: i.title, description, images: [image] },
    robots: i.noindex ? { index: false, follow: true } : { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
  };
  if (i.prev || i.next) m.pagination = { previous: i.prev ?? null, next: i.next ?? null };
  return m;
}

/** Listings with filters / sorting / search are duplicates of the clean listing: noindex them, keep following links. */
export function isFilteredListing(sp: Record<string, string | string[] | undefined>, keep: string[] = ["page"]): boolean {
  return Object.entries(sp).some(([k, v]) => v !== undefined && v !== "" && !keep.includes(k));
}
