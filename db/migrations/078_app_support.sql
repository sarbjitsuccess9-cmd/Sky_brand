-- Mobile app support (Capacitor Android/iOS + PWA): push devices and the in-app notification inbox.
-- Members are identified like everywhere else: (user_role, user_id) — see CLAUDE.md "ID mapping".

CREATE TABLE IF NOT EXISTS app_devices (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_role    VARCHAR(20)  NOT NULL,
  user_id      INT UNSIGNED NOT NULL,
  platform     ENUM('ios','android','web') NOT NULL,
  token        VARCHAR(512) NOT NULL,                 -- FCM registration token (or APNs token via FCM)
  token_hash   CHAR(64)     NOT NULL,                 -- sha256(token): unique key (a token moves to whoever signed in last)
  app_version  VARCHAR(20)  NULL,
  locale       VARCHAR(20)  NULL,
  topics       VARCHAR(255) NOT NULL DEFAULT 'orders,support,offers', -- comma list the member agreed to
  enabled      TINYINT(1)   NOT NULL DEFAULT 1,
  last_seen    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_app_devices_token (token_hash),
  KEY idx_app_devices_user (user_role, user_id, enabled)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_notifications (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_role   VARCHAR(20)  NOT NULL,
  user_id     INT UNSIGNED NOT NULL,
  topic       VARCHAR(30)  NOT NULL DEFAULT 'general', -- orders | support | offers | account | general
  title       VARCHAR(160) NOT NULL,
  body        VARCHAR(500) NOT NULL DEFAULT '',
  link        VARCHAR(300) NOT NULL DEFAULT '',        -- in-app path such as /account/orders/SKY123
  push_status ENUM('none','sent','failed','skipped') NOT NULL DEFAULT 'none',
  read_at     DATETIME     NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_notif_user (user_role, user_id, read_at, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
