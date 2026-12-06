-- Sky Academy v2: access models, degrees, support channels, completion rules, video progress, certificates, reviews.
-- Additive and idempotent. Existing courses keep working (access backfilled from price in db/seeds/072_academy_v2.sql).

-- ---------- Course settings (a course = a row in `tutorials`) ----------
ALTER TABLE tutorials
  ADD COLUMN IF NOT EXISTS kind ENUM('course','degree') NOT NULL DEFAULT 'course' AFTER slug,
  ADD COLUMN IF NOT EXISTS access ENUM('free','paid','included_in_plan','members_only') NOT NULL DEFAULT 'free' AFTER price,
  ADD COLUMN IF NOT EXISTS min_plan VARCHAR(20) NULL AFTER access,                       -- planRank id: ignite / ascend / summit …
  ADD COLUMN IF NOT EXISTS members_roles VARCHAR(160) NULL AFTER min_plan,               -- comma list of session roles that get it free: entrepreneur,customer,network,vendor,retailer,franchise
  ADD COLUMN IF NOT EXISTS validity_days INT NULL AFTER members_roles,                   -- NULL = lifetime
  ADD COLUMN IF NOT EXISTS ch_chat TINYINT(1) NOT NULL DEFAULT 0 AFTER validity_days,
  ADD COLUMN IF NOT EXISTS ch_voice TINYINT(1) NOT NULL DEFAULT 0 AFTER ch_chat,
  ADD COLUMN IF NOT EXISTS ch_video TINYINT(1) NOT NULL DEFAULT 0 AFTER ch_voice,
  ADD COLUMN IF NOT EXISTS ch_forum TINYINT(1) NOT NULL DEFAULT 0 AFTER ch_video,
  ADD COLUMN IF NOT EXISTS support_schedule VARCHAR(255) NULL AFTER ch_forum,            -- "Live chat 10am–7pm · Video call Sat 5pm"
  ADD COLUMN IF NOT EXISTS sequential TINYINT(1) NOT NULL DEFAULT 0 AFTER support_schedule,
  ADD COLUMN IF NOT EXISTS pass_mark TINYINT UNSIGNED NOT NULL DEFAULT 70 AFTER sequential,   -- quiz pass %
  ADD COLUMN IF NOT EXISTS has_certificate TINYINT(1) NOT NULL DEFAULT 1 AFTER pass_mark,
  ADD COLUMN IF NOT EXISTS language VARCHAR(40) NOT NULL DEFAULT 'English' AFTER has_certificate,
  ADD COLUMN IF NOT EXISTS sample_video VARCHAR(255) NULL AFTER language,               -- free preview that auto-starts (muted) on the course page
  ADD COLUMN IF NOT EXISTS faqs LONGTEXT NULL AFTER sample_video,                        -- JSON [{q,a}]
  ADD COLUMN IF NOT EXISTS resources LONGTEXT NULL AFTER faqs,                           -- JSON [{title,url}]
  ADD COLUMN IF NOT EXISTS instructors LONGTEXT NULL AFTER resources;                    -- JSON [{name,title,photo}] (falls back to instructor_*)

ALTER TABLE tutorials ADD INDEX IF NOT EXISTS idx_tutorials_kind (kind, status);

-- A degree / programme = several courses, one certificate.
CREATE TABLE IF NOT EXISTS degree_courses (
  degree_id INT(11) NOT NULL,
  course_id INT(11) NOT NULL,
  sort_order INT(11) NOT NULL DEFAULT 0,
  PRIMARY KEY (degree_id, course_id),
  KEY idx_degree_courses_course (course_id),
  CONSTRAINT fk_degree_courses_degree FOREIGN KEY (degree_id) REFERENCES tutorials (id) ON DELETE CASCADE,
  CONSTRAINT fk_degree_courses_course FOREIGN KEY (course_id) REFERENCES tutorials (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Lessons ----------
ALTER TABLE course_lessons
  ADD COLUMN IF NOT EXISTS kind ENUM('video','reading','quiz','assignment') NOT NULL DEFAULT 'video' AFTER sort_order,
  ADD COLUMN IF NOT EXISTS embed_url VARCHAR(255) NULL AFTER video_url,                  -- YouTube/Vimeo embed (cannot be verified server-side → no full-watch rule)
  ADD COLUMN IF NOT EXISTS poster VARCHAR(255) NULL AFTER embed_url,
  ADD COLUMN IF NOT EXISTS duration_sec INT NULL AFTER duration_min,                     -- real video length, learned from the first player report
  ADD COLUMN IF NOT EXISTS require_full_watch TINYINT(1) NOT NULL DEFAULT 0 AFTER is_preview,
  ADD COLUMN IF NOT EXISTS drip_days INT NOT NULL DEFAULT 0 AFTER require_full_watch,    -- unlocks N days after enrolment
  ADD COLUMN IF NOT EXISTS chapters LONGTEXT NULL AFTER drip_days,                       -- JSON [{t:seconds,title}]
  ADD COLUMN IF NOT EXISTS transcript MEDIUMTEXT NULL AFTER chapters,
  ADD COLUMN IF NOT EXISTS takeaways LONGTEXT NULL AFTER transcript,                     -- JSON ["…"]
  ADD COLUMN IF NOT EXISTS quiz LONGTEXT NULL AFTER takeaways,                           -- JSON [{q,options:[…],answer:index}]
  ADD COLUMN IF NOT EXISTS assignment_prompt TEXT NULL AFTER quiz;

-- ---------- Enrolments ----------
ALTER TABLE course_enrollments
  ADD COLUMN IF NOT EXISTS source VARCHAR(30) NULL AFTER status,                         -- NULL = bought / free, 'plan', 'members', 'degree:<id>', 'staff'
  ADD COLUMN IF NOT EXISTS expires_at DATETIME NULL AFTER completed_at;

-- Per-lesson state while learning. `course_lesson_progress` (done marks) stays the source of truth for "done".
CREATE TABLE IF NOT EXISTS course_lesson_state (
  enrollment_id INT(11) NOT NULL,
  lesson_id INT(11) NOT NULL,
  position_sec INT NOT NULL DEFAULT 0,                  -- resume point
  watched_sec INT NOT NULL DEFAULT 0,                   -- server-verified seconds of distinct video watched
  segments TEXT NULL,                                   -- merged "start-end,start-end" watched ranges (seconds)
  quiz_score TINYINT UNSIGNED NULL,
  answer TEXT NULL,                                     -- assignment text
  first_beat_at DATETIME NULL,
  last_beat_at DATETIME NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (enrollment_id, lesson_id),
  CONSTRAINT fk_course_state_enrollment FOREIGN KEY (enrollment_id) REFERENCES course_enrollments (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS course_notes (
  enrollment_id INT(11) NOT NULL,
  lesson_id INT(11) NOT NULL,
  body TEXT NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (enrollment_id, lesson_id),
  CONSTRAINT fk_course_notes_enrollment FOREIGN KEY (enrollment_id) REFERENCES course_enrollments (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Q&A forum under a course (staff answer from Admin → Academy → course).
CREATE TABLE IF NOT EXISTS course_questions (
  id INT(11) NOT NULL AUTO_INCREMENT,
  tutorial_id INT(11) NOT NULL,
  lesson_id INT(11) NULL,
  asker_role VARCHAR(20) NOT NULL,
  asker_id INT(11) NOT NULL,
  asker_name VARCHAR(120) NOT NULL,
  body TEXT NOT NULL,
  answer TEXT NULL,
  answered_by VARCHAR(120) NULL,
  answered_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_course_questions_course (tutorial_id, created_at),
  CONSTRAINT fk_course_questions_course FOREIGN KEY (tutorial_id) REFERENCES tutorials (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Certificates, verified at /learn/verify/<code>.
CREATE TABLE IF NOT EXISTS course_certificates (
  id INT(11) NOT NULL AUTO_INCREMENT,
  code VARCHAR(24) NOT NULL,
  enrollment_id INT(11) NOT NULL,
  tutorial_id INT(11) NOT NULL,
  user_role VARCHAR(20) NOT NULL,
  user_id INT(11) NOT NULL,
  holder_name VARCHAR(160) NOT NULL,
  issued_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_course_cert_code (code),
  UNIQUE KEY uq_course_cert_enrollment (enrollment_id),
  KEY idx_course_cert_user (user_role, user_id),
  CONSTRAINT fk_course_cert_course FOREIGN KEY (tutorial_id) REFERENCES tutorials (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Reviews & ratings for anything rankable (target_type 'course' here). Shared with the visibility/ranking work: CREATE IF NOT EXISTS.
CREATE TABLE IF NOT EXISTS sky_reviews (
  id INT(11) NOT NULL AUTO_INCREMENT,
  target_type VARCHAR(30) NOT NULL,
  target_id INT(11) NOT NULL,
  reviewer_role VARCHAR(20) NOT NULL,
  reviewer_id INT(11) NOT NULL,
  reviewer_name VARCHAR(120) NULL,
  rating TINYINT UNSIGNED NOT NULL,
  title VARCHAR(160) NULL,
  body TEXT NULL,
  is_verified TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('visible','hidden') NOT NULL DEFAULT 'visible',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sky_review_one (target_type, target_id, reviewer_role, reviewer_id),
  KEY idx_sky_reviews_target (target_type, target_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
