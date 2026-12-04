-- Programs (a person is in ONE program at a time) + DB-controlled app configuration + business-type synonyms.
-- Docs: docs/modules/programs.md

-- A person = normalised email (person_key) and/or last-10-digit phone (phone_key). One membership row per account.
--   active → current program · left → left on left_at, data kept until purge_after (left_at + 15 days) ·
--   purged → app-owned data cleared by scripts/purge-left-programs.mjs (only an agent can recover it: recovered_by / note).
CREATE TABLE IF NOT EXISTS sky_program_memberships (
  id           INT           NOT NULL AUTO_INCREMENT PRIMARY KEY,
  person_key   VARCHAR(190)  NOT NULL,                        -- lower(email), or 'tel:<10 digits>' when there is no email
  email        VARCHAR(190)  NULL,
  phone_key    VARCHAR(15)   NULL,                            -- last 10 digits of the mobile number
  role         VARCHAR(20)   NOT NULL,                        -- customer | entrepreneur | vendor | retailer | network | franchise
  account_id   INT           NOT NULL,                        -- id in that role's table (see src/features/accounts/registry.ts)
  status       ENUM('active','left','purged') NOT NULL DEFAULT 'active',
  joined_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  left_at      DATETIME      NULL,
  purge_after  DATETIME      NULL,
  recovered_by VARCHAR(120)  NULL,                            -- agent who restored purged data
  note         VARCHAR(255)  NULL,
  UNIQUE KEY uq_membership_account (role, account_id),
  KEY idx_person (person_key, status),
  KEY idx_phone (phone_key, status),
  KEY idx_purge (status, purge_after)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- App configuration the admin edits without a deploy (announcement bar, maintenance, versions, feature flags, contacts, tab bar…).
CREATE TABLE IF NOT EXISTS sky_app_config (
  `key`       VARCHAR(60)  NOT NULL PRIMARY KEY,
  `value`     LONGTEXT     NOT NULL,                          -- JSON, validated by src/features/appConfig/schema.ts
  description VARCHAR(255) NULL,
  updated_by  INT          NULL,                              -- users.id of the staff member
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Extra search words for the business-type suggestions ("soap", "clinic", "kirana"…). `keywords` (042) stays as it is.
ALTER TABLE sky_business_types ADD COLUMN IF NOT EXISTS synonyms TEXT NULL AFTER keywords;
