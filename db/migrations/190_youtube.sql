-- YouTube publishing (Admin → Videos & YouTube). One connected channel (id = 1) and one row per video.
-- The refresh token is AES-GCM encrypted by the app (features/gateways/crypto); it is never shown or logged.
CREATE TABLE IF NOT EXISTS sky_youtube_channel (
  id                INT UNSIGNED NOT NULL DEFAULT 1,
  channel_id        VARCHAR(40)  NOT NULL,
  channel_title     VARCHAR(160) NULL,
  refresh_token_enc TEXT         NOT NULL,
  scope             VARCHAR(400) NULL,
  connected_by      INT UNSIGNED NULL,
  connected_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_videos (
  id                INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug              VARCHAR(160) NOT NULL,
  title             VARCHAR(100) NOT NULL,
  description       TEXT         NOT NULL,
  tags              VARCHAR(500) NULL COMMENT 'comma separated',
  privacy           VARCHAR(10)  NOT NULL DEFAULT 'public' COMMENT 'public | unlisted | private',
  category_id       VARCHAR(4)   NOT NULL DEFAULT '22' COMMENT 'YouTube category id (22 = People & Blogs, 27 = Education, 26 = How-to & Style)',
  language          VARCHAR(8)   NOT NULL DEFAULT 'en',
  show_on_site      TINYINT(1)   NOT NULL DEFAULT 1,
  file_path         VARCHAR(400) NULL COMMENT 'private file waiting to be sent; cleared after a successful upload',
  file_size         BIGINT UNSIGNED NULL,
  mime              VARCHAR(40)  NULL,
  status            VARCHAR(12)  NOT NULL DEFAULT 'draft' COMMENT 'draft | queued | uploading | published | failed',
  youtube_id        VARCHAR(20)  NULL,
  error             VARCHAR(500) NULL,
  bytes_sent        BIGINT UNSIGNED NOT NULL DEFAULT 0,
  attempts          INT UNSIGNED NOT NULL DEFAULT 0,
  created_by        INT UNSIGNED NULL,
  created_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  published_at      DATETIME     NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_video_slug (slug),
  KEY idx_video_status (status, updated_at),
  KEY idx_video_public (show_on_site, privacy, status, published_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
