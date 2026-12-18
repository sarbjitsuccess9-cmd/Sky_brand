export type VideoRow = {
  id: number; slug: string; title: string; description: string; tags: string | null; privacy: "public" | "unlisted" | "private";
  category_id: string; language: string; show_on_site: number; file_path: string | null; file_size: number | null; mime: string | null;
  status: "draft" | "queued" | "uploading" | "published" | "failed"; youtube_id: string | null; error: string | null;
  bytes_sent: number; attempts: number; created_at: string; updated_at: string; published_at: string | null;
};

export const CATEGORIES: { id: string; label: string }[] = [
  { id: "22", label: "People & Blogs" }, { id: "27", label: "Education" }, { id: "26", label: "How-to & Style" },
  { id: "28", label: "Science & Technology" }, { id: "24", label: "Entertainment" }, { id: "25", label: "News & Politics" }, { id: "19", label: "Travel & Events" },
];
export const LANGS: { id: string; label: string }[] = [
  { id: "en", label: "English" }, { id: "hi", label: "Hindi" }, { id: "pa", label: "Punjabi" }, { id: "gu", label: "Gujarati" },
  { id: "mr", label: "Marathi" }, { id: "ta", label: "Tamil" }, { id: "te", label: "Telugu" }, { id: "bn", label: "Bengali" }, { id: "kn", label: "Kannada" }, { id: "ml", label: "Malayalam" },
];
export const MAX_TITLE = 100;
export const MAX_DESC = 4800; // YouTube allows 5,000 bytes; leave room for multi-byte letters
