import "server-only";
import { exec } from "@/lib/db";
import { rebuildAllSummaries } from "@/features/reviews/summary";

// Bulk refresh of sales/uses counters and rating summaries, at most every 30 minutes (claimed in the DB so
// several server processes don't all do it). Ranking reads these tables instead of scanning orders per row.
// Every ranked listing calls this, so the check itself must be free: this process looks at the DB claim at most once a minute
// (it used to run an INSERT IGNORE + an UPDATE on every single request). `force` always goes to the DB.
let inFlight: Promise<void> | null = null;
let checkedAt = 0;
let seeded = false;

export function maybeRefreshStats(force = false): Promise<void> {
  if (!force && !inFlight && Date.now() - checkedAt < 60_000) return Promise.resolve();
  return (inFlight ??= run(force).finally(() => {
    inFlight = null;
    checkedAt = Date.now();
  }));
}

async function run(force: boolean) {
  try {
    if (!seeded) {
      await exec("INSERT IGNORE INTO sky_rank_settings (setting_key, setting_value) VALUES ('stats_refreshed_at', '2000-01-01 00:00:00')");
      seeded = true;
    }
    const claim = await exec(
      `UPDATE sky_rank_settings SET setting_value = NOW() WHERE setting_key = 'stats_refreshed_at' AND (? = 1 OR setting_value < NOW() - INTERVAL 30 MINUTE)`,
      [force ? 1 : 0],
    );
    if (!claim.affectedRows) return;
    const upsert = `ON DUPLICATE KEY UPDATE sales_30d = VALUES(sales_30d), sales_total = VALUES(sales_total), uses_total = VALUES(uses_total), refreshed_at = NOW()`;
    await exec(
      `INSERT INTO sky_rank_stats (target_type, target_id, sales_30d, sales_total, uses_total)
       SELECT 'product', oi.product_id, SUM(CASE WHEN o.date_created >= NOW() - INTERVAL 30 DAY THEN oi.quantity ELSE 0 END), SUM(oi.quantity), SUM(oi.quantity)
       FROM order_items oi JOIN order_list o ON o.id = oi.order_id WHERE o.status NOT IN (5, 6) GROUP BY oi.product_id ${upsert}`,
    );
    await exec(
      `INSERT INTO sky_rank_stats (target_type, target_id, sales_30d, sales_total, uses_total)
       SELECT 'course', tutorial_id, SUM(price > 0 AND created_at >= NOW() - INTERVAL 30 DAY), SUM(price > 0), COUNT(*)
       FROM course_enrollments WHERE status IN ('enrolled', 'completed') GROUP BY tutorial_id ${upsert}`,
    );
    await exec(
      `INSERT INTO sky_rank_stats (target_type, target_id, sales_30d, sales_total, uses_total)
       SELECT 'consultant', consultant_id, SUM(is_free = 0 AND created_at >= NOW() - INTERVAL 30 DAY), SUM(is_free = 0), COUNT(*)
       FROM consultant_bookings WHERE status <> 'cancelled' GROUP BY consultant_id ${upsert}`,
    );
    await exec(
      `INSERT INTO sky_rank_stats (target_type, target_id, sales_30d, sales_total, uses_total)
       SELECT 'webinar', webinar_id, 0, 0, COUNT(*) FROM webinar_registrations GROUP BY webinar_id ${upsert}`,
    ).catch(() => undefined); // webinars workstream may not have shipped its tables yet
    await rebuildAllSummaries();
    await exec("DELETE FROM sky_view_hits WHERE (kind = 'view' AND created_at < NOW() - INTERVAL 45 DAY) OR (kind <> 'view' AND created_at < NOW() - INTERVAL 2 DAY)");
  } catch (e) {
    console.error("[visibility] stats refresh failed", e);
  }
}
