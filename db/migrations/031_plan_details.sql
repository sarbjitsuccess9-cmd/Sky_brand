-- Display details for Business Engine plans (subscription_plans keeps name/price/features for the PHP app too).
-- Only plans with a row here are shown on /you and in Engine → Billing.
CREATE TABLE IF NOT EXISTS sky_plan_details (
  plan_id      VARCHAR(50)  NOT NULL PRIMARY KEY,       -- subscription_plans.plan_id
  tagline      VARCHAR(200) NULL,
  free_months  TINYINT      NOT NULL DEFAULT 0,          -- first N months free when you pick this plan
  badge        VARCHAR(60)  NULL,
  is_featured  TINYINT(1)   NOT NULL DEFAULT 0,
  contact_only TINYINT(1)   NOT NULL DEFAULT 0,          -- "Let's talk" instead of a price
  matrix       LONGTEXT     NULL,                        -- JSON for the comparison table (see src/features/home/plans.ts)
  sort_order   INT          NOT NULL DEFAULT 0,
  updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
