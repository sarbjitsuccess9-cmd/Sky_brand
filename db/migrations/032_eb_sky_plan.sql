-- eb_vendor_list.subscription_plan is a legacy ENUM('starter','growth','accelerator','enterprise') the PHP app relies on,
-- so the current plan id (spark, ignite, ascend, summit, titan, empire, …) lives in this new column.
-- The app writes both: sky_plan = real plan, subscription_plan = closest legacy value (see legacyPlanEnum()).
ALTER TABLE eb_vendor_list ADD COLUMN IF NOT EXISTS sky_plan VARCHAR(50) NULL AFTER subscription_plan;
UPDATE eb_vendor_list SET sky_plan = subscription_plan WHERE sky_plan IS NULL AND subscription_plan IS NOT NULL;
