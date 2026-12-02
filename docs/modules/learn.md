# Module: Sky Academy (education & training)

Goal-first learning: pick what you want to do → see courses with outcomes, length and price → enrol → lesson player with progress.

## Routes
| Route | File | What |
|---|---|---|
| `/learn` | `src/app/(site)/learn/page.tsx` | Hero + stats, step 1 goal tiles (tracks), step 2 animated filtered course grid (`?track=`), featured course, how-it-works, CTAs |
| `/learn/[slug]` | `src/app/(site)/learn/[slug]/page.tsx` | Course: hero, What you'll learn, curriculum accordion (previews), about, instructor, sticky `EnrollBox`, related |
| `/learn/[slug]/play?l=<lessonId>` | `src/app/(site)/learn/[slug]/play/page.tsx` | Lesson player. Enrolled → all lessons + "Mark as done"; others → preview lessons only. `?done=1` shows the completion banner |
| `/learn/my` | `src/app/(site)/learn/my/page.tsx` | Signed-in user's courses with progress (any role) |

## Code
- `src/features/learn/queries.ts` — legacy `listTutorials/getTutorial/...` (used by `/you`, Engine → Learn, Admin → Tutorials) plus `listTracks`, `listCourses`, `getCourse`, `getLessons`, `relatedCourses`, `academyStats`, `getEnrollment`, `hasAccess`, `listMyCourses`.
- `src/features/learn/actions.ts` — `enrollAction` (free → enrolled; paid → Razorpay order if keys set, else `pending_payment` + call-back phone), `verifyCoursePaymentAction`, `markLessonDoneAction` (completes the course when all lessons are done).
- Components: `CourseCard` (the course tile), `AcademyExplorer` (client: goal tiles + filters + search + animated grid), `EnrollBox` (client: price box, Razorpay hand-off), `Curriculum`, `TutorialCard` (old lesson tile, still used by `/you` and Engine).
- Images: `src/features/learn/media.ts` → `public/media/learn/*`.

## Tables (db/migrations/041_academy.sql, content in db/seeds/061_academy.sql)
- `tutorials` (= a course) + new columns: `track, price, compare_price, outcomes (JSON array), audience, instructor_name/title/photo, cover, lessons_count, is_featured`.
- `course_tracks` — the goal tiles (slug, title, tagline, image, accent, sort_order).
- `course_lessons` — `tutorial_id, sort_order, title, summary, duration_min, video_url, body, is_preview`. A course without rows plays as one lesson (id 0).
- `course_enrollments` — one per `(user_role, user_id, tutorial_id)`; status `enrolled | pending_payment | completed | cancelled`; price at enrolment, call-back phone, Razorpay ids.
- `course_lesson_progress` — `(enrollment_id, lesson_id)` done marks.

## Add a course
Insert into `tutorials` (set `track` to a `course_tracks.slug`, `price` 0 for free, `outcomes` as a JSON array), then add `course_lessons` rows (mark one `is_preview = 1`). Pending paid enrolments (no Razorpay keys) are call-back requests: `SELECT * FROM course_enrollments WHERE status = 'pending_payment'`; set `status = 'enrolled'` after payment.

Lesson videos on preview lessons reuse the stock clips in `/public/media/video` as placeholders until real lessons are recorded.
