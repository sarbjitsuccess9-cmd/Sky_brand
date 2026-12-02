-- Sky Academy: courses (the existing `tutorials` table, extended), tracks, lessons, enrollments and progress.
-- Idempotent: safe to re-run. `tutorials` is a Sky app table (001_sky_app_core.sql), not a legacy PHP table.

CREATE TABLE IF NOT EXISTS course_tracks (
  id INT(11) NOT NULL AUTO_INCREMENT,
  slug VARCHAR(40) NOT NULL,
  title VARCHAR(120) NOT NULL,
  tagline VARCHAR(255) NULL,          -- "You'll be able to…" line on the goal tile
  image VARCHAR(255) NULL,
  accent VARCHAR(20) NOT NULL DEFAULT 'brand',
  sort_order INT(11) NOT NULL DEFAULT 0,
  status TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_course_tracks_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE tutorials
  ADD COLUMN IF NOT EXISTS track VARCHAR(40) NULL AFTER category,
  ADD COLUMN IF NOT EXISTS price DECIMAL(10,2) NOT NULL DEFAULT 0 AFTER track,
  ADD COLUMN IF NOT EXISTS compare_price DECIMAL(10,2) NULL AFTER price,
  ADD COLUMN IF NOT EXISTS outcomes LONGTEXT NULL AFTER compare_price,          -- JSON array of "what you'll learn"
  ADD COLUMN IF NOT EXISTS audience VARCHAR(255) NULL AFTER outcomes,
  ADD COLUMN IF NOT EXISTS instructor_name VARCHAR(120) NULL AFTER audience,
  ADD COLUMN IF NOT EXISTS instructor_title VARCHAR(160) NULL AFTER instructor_name,
  ADD COLUMN IF NOT EXISTS instructor_photo VARCHAR(255) NULL AFTER instructor_title,
  ADD COLUMN IF NOT EXISTS cover VARCHAR(255) NULL AFTER instructor_photo,
  ADD COLUMN IF NOT EXISTS lessons_count INT(11) NOT NULL DEFAULT 0 AFTER cover,
  ADD COLUMN IF NOT EXISTS is_featured TINYINT(1) NOT NULL DEFAULT 0 AFTER lessons_count;

ALTER TABLE tutorials ADD INDEX IF NOT EXISTS idx_tutorials_track (track, status, sort_order);

CREATE TABLE IF NOT EXISTS course_lessons (
  id INT(11) NOT NULL AUTO_INCREMENT,
  tutorial_id INT(11) NOT NULL,
  sort_order INT(11) NOT NULL DEFAULT 0,
  title VARCHAR(200) NOT NULL,
  summary VARCHAR(400) NULL,
  duration_min INT(11) NOT NULL DEFAULT 5,
  video_url VARCHAR(255) NULL,
  body MEDIUMTEXT NULL,
  is_preview TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_course_lessons_order (tutorial_id, sort_order),
  CONSTRAINT fk_course_lessons_tutorial FOREIGN KEY (tutorial_id) REFERENCES tutorials (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per (signed-in user, course). user_role + user_id because every user type can learn:
-- customer → client_list.id, entrepreneur → eb_vendor_list.id, vendor → vendor_list.id, etc. (src/lib/session.ts)
CREATE TABLE IF NOT EXISTS course_enrollments (
  id INT(11) NOT NULL AUTO_INCREMENT,
  user_role VARCHAR(20) NOT NULL,
  user_id INT(11) NOT NULL,
  tutorial_id INT(11) NOT NULL,
  status ENUM('enrolled','pending_payment','completed','cancelled') NOT NULL DEFAULT 'enrolled',
  price DECIMAL(10,2) NOT NULL DEFAULT 0,             -- price at the time of enrolment
  phone VARCHAR(20) NULL,                             -- call-back number for pending payments
  razorpay_order_id VARCHAR(100) NULL,
  razorpay_payment_id VARCHAR(100) NULL,
  paid_at DATETIME NULL,
  completed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_course_enrollment (user_role, user_id, tutorial_id),
  KEY idx_course_enrollments_tutorial (tutorial_id, status),
  CONSTRAINT fk_course_enrollments_tutorial FOREIGN KEY (tutorial_id) REFERENCES tutorials (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- lesson_id 0 = "the whole course" for courses that have no course_lessons rows.
CREATE TABLE IF NOT EXISTS course_lesson_progress (
  enrollment_id INT(11) NOT NULL,
  lesson_id INT(11) NOT NULL,
  done_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (enrollment_id, lesson_id),
  CONSTRAINT fk_course_progress_enrollment FOREIGN KEY (enrollment_id) REFERENCES course_enrollments (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
