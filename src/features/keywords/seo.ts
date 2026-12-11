import "server-only";
import { query } from "@/lib/db";

// Keyword bank → SEO module. Pages call this from generateMetadata so the keywords staff mapped to a page reach its <meta keywords>.
// Never throws: when the tables are missing (migration 086 not applied) it returns [].
export async function keywordsForPath(path: string, limit = 8): Promise<string[]> {
  try {
    const rows = await query<{ term: string }>(
      `SELECT k.term FROM sky_keyword_targets t JOIN sky_keywords k ON k.id = t.keyword_id
       WHERE t.target_path = ? AND t.is_primary = 1 AND k.status IN ('target','active')
       ORDER BY k.priority DESC, k.monthly_volume DESC, k.id LIMIT ?`,
      [path, limit],
    );
    return rows.map((r) => r.term);
  } catch {
    return [];
  }
}
