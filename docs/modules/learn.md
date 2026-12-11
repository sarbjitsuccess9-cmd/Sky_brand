# Module: Sky Academy — "Degrees & Courses" (v2)

Goal-first learning: pick a goal → see degrees/courses with access badge, outcomes, length → enrol (free / paid / included / members) → watch in the lesson player → certificate with a public verify code.

## Routes
| Route | File | What |
|---|---|---|
| `/learn` | `src/app/(site)/learn/page.tsx` | "Degrees & Courses" hero + stats (courses, degrees, learners), goal tiles, `AcademyExplorer` (filters: degrees / free / paid / included in plan / for members) |
| `/learn/[slug]` | `.../[slug]/page.tsx` | Course or degree: access badge, auto-playing muted sample video, degree path, curriculum, FAQs, resources, instructors, `SupportPanel` (chat/voice/video/forum by course options), verified reviews, `EnrollBox` |
| `/learn/[slug]/play?l=<id>` | `.../play/page.tsx` | Lesson player. Degree slug → redirects to first member course. Lock reasons (sequential / drip), Q&A, done banner with certificate link |
| `/learn/my` | `.../my/page.tsx` | My courses + progress + certificate links |
| `/learn/verify/[code]` | `.../verify/[code]/page.tsx` | Public certificate (printable) + verification of a unique code |
| `/admin/academy` | `src/app/admin/(panel)/academy/page.tsx` | Enrolments (+ tab back to courses) |
| `/admin/academy/courses`, `/courses/[id]` | `.../academy/courses/*` | Course/degree list and editor (`new` creates). All options below + lessons + video upload + Q&A answers |

## Access model (`tutorials.access`)
`free` · `paid` (price, compare_price) · `included_in_plan` (`min_plan`, compared via `planAtLeast`) · `members_only` (`members_roles` CSV: `entrepreneur, network, customer, vendor, retailer, franchise`). Plan/members courses auto-enrol lazily in `accessState()` (`enroll.ts`) when the member qualifies. Paid → `PayButton` (purpose `course`); the server quotes from the `pending_payment` enrolment and `fulfil` sets it `enrolled` (offline mode = staff call-back). `validity_days` sets `course_enrollments.expires_at`. `kind='degree'` bundles courses via `degree_courses`; enrolling grants members (`source='degree:<id>'`), finishing all issues the degree certificate. Badges: `access-label.ts` (`accessBadge`).

## Learning rules
- Per lesson `require_full_watch`: ≥ `WATCH_THRESHOLD` (95%) of `duration_sec`. The player merges played ranges client-side; `reportWatchAction` (heartbeat) merges segments server-side and caps verified seconds at `elapsed*2.2 + 20` (plausibility), forgiving the last ~0.7s tail. Rules live in `rules.ts` (pure).
- `sequential` (previous lesson done) and per-lesson `drip_days` (from enrolment) → `lockReason`.
- Quiz lessons (`quiz` JSON, `pass_mark`; correct answers never sent to the client), assignment lessons (`assignment_prompt`, text answer).
- `completeLessonAction` re-checks `completionBlocker` on the server. `markLessonDoneAction(form)` kept as a wrapper for old forms.
- Player: HTML5 video (local `/media` or uploaded paths, or `embed_url`), resume, speed, chapters, transcript, takeaways, notes, autoplay-next (`localStorage sky-learn-auto`).

## Tables (migration 072_academy_v2.sql; seed 072_academy_v2.sql)
- `tutorials` + `kind, access, min_plan, members_roles, validity_days, ch_chat/voice/video/forum, support_schedule, sequential, pass_mark, has_certificate, language, sample_video, faqs, resources, instructors` (JSON text for the last four).
- `course_lessons` + `kind, embed_url, poster, duration_sec, require_full_watch, drip_days, chapters, transcript, takeaways, quiz, assignment_prompt`.
- `course_enrollments` + `source, expires_at`.
- New: `degree_courses`, `course_lesson_state` (position, watched_sec, segments, quiz_score, answer, beat times), `course_notes`, `course_questions`, `course_certificates` (unique `code`), `sky_reviews`.
- `sky_reviews(target_type, target_id, reviewer_role, reviewer_id, rating, …)`: unique per reviewer+target; Academy writes `target_type='course'` only for verified enrolments.
- Support team `academy` (topic prefixes `course,degree,academy`); chat/callback topic is `course:<slug>`.

## Code
`queries.ts` (reads; legacy `listTutorials/getTutorial/...` kept for `/you`, Engine, Admin Tutorials) · `enroll.ts` (server-only: access, purchase, settle, certificate, degree roll-up) · `actions.ts` · `rules.ts`, `access-label.ts` (pure) · `admin/{parse,queries,actions}.ts` + `admin/components/{CourseForm,LessonForm,AssetInput}` (staff uploads reuse `/api/admin/mlm-media/upload`).
Components: `LessonPlayer`, `SampleVideo`, `SupportPanel`, `Reviews`, `QnA`, `EnrollBox`, `CourseCard`, `Curriculum`, `AcademyExplorer`, `PrintButton`.

## Add a course
Admin → Degrees & courses → New. Set access, price/plan/audience, channels, then add lessons (upload video or paste URL/embed). Seed demo content: `db/seeds/072_academy_v2.sql` (8 courses + `diploma-business-ownership`); lesson videos are placeholder stock clips from `/public/media/video`.
