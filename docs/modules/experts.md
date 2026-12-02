# Experts (consultants)

Members book business coaches, documentation guides, CAs, lawyers, marketers, funding, tech, trade and HR experts —
on Zoom, face to face, a phone call or chat. Works for **every signed-in role** (shopper, entrepreneur, B2B/retail seller,
network, franchise); staff can view but not book.

## Routes
| Route | File | What |
|---|---|---|
| `/experts` | `src/app/(site)/experts/page.tsx` | Directory: hero + portrait mosaic, ways to meet, type chips (`?type=`), search (`?q=`), liquid toggles “Free first session” (`?free=1`) and, for members, “Online only” (`?online=1`); platform tiles filter `?platform=` (members only). |
| `/experts/[slug]` | `src/app/(site)/experts/[slug]/page.tsx` | Profile, what they provide, how it works, booking panel, related experts. |
| `/experts/bookings` | `src/app/(site)/experts/bookings/page.tsx` | My sessions (upcoming/earlier), cancel. |
| `/admin/experts` | `src/app/admin/(panel)/experts/page.tsx` | Bookings by status (confirm/done/cancel + note to member), experts list (Live/Hidden, free first session on/off, platform prices), free-window setting. |
| `/you` section | `ExpertsShowcase` | “Stuck on a form? Talk to a person — today.” — one face per speciality. |

## Code — `src/features/experts/`
- `types.ts` — `EXPERT_TYPES`, `PLATFORMS`, `BOOKING_STATUSES`, shapes (client-safe).
- `queries.ts` — `listExperts`, `getExpert`, `countExpertsByType`, `platformsForSignedIn` (returns an empty map without a session, so prices never reach logged-out browsers), `freeSessionStatus`, `myBookings`, admin lists.
- `actions.ts` — `bookExpertAction`, `cancelMyBookingAction`, `adminUpdateBookingAction`, `adminToggleExpertAction`, `adminSavePlatformsAction`, `adminSaveFreeWindowAction`.
- `components/` — `ExpertCard`, `BookingForm` (client), `CancelBooking` (client), `ExpertToggles` (client, `LiquidToggle`), `ExpertsShowcase`, `ExpertAdminForms` (client), `PlatformIcon`, `TypeIcon`.

## Tables (migration `040_experts.sql`, seed `060_experts.sql`)
- `consultants` — profile (slug, photo, title, `type`, bio, `provides` JSON array, languages, city, years, rating, sessions_done, `free_first_session`, `is_active`, sort_order).
- `consultant_platforms` — `(consultant_id, platform)` unique; `platform` ∈ zoom | in_person | call | chat, `price_per_hour`, `details` (address / link note), `is_active`.
- `consultant_bookings` — `user_role` + `user_id` (id in that role's table), contact snapshot, platform, `scheduled_at` (IST wall clock), `duration_min` (30/60/90), topic, notes, `price_quoted`, `is_free`, `free_key`, `status` (requested → confirmed → done | cancelled), `staff_note`.
- `settings.free_consult_days` (default 15).

## Rules
- **Members-only details:** platforms, addresses and prices are only loaded for a session (`platformsForSignedIn`); the platform filter is ignored for logged-out visitors.
- **Free first session:** eligible when the member signed up ≤ `free_consult_days` days ago (sign-up date per role: `eb_vendor_list.registration_date`, `client_list.date_created`, `vendor_list.date_created`, `b_vendor_list` / `m_vendor_list` / `f_distributor_list.registration_date`), the expert offers it, the session is ≤ 60 min, and the member holds no other free booking. `free_key = "role:id"` is UNIQUE, so it's single-use even under double clicks; cancelling (by member or staff) sets it back to NULL and returns the free session.
- **Booking rules:** 9 AM – 9 PM IST, ≥ 2 h ahead, ≤ 60 days ahead, no overlap with the expert's requested/confirmed sessions (checked under a row lock).
- Add a new speciality: add it to `EXPERT_TYPES` (+ icon in `TypeIcon.tsx`) and seed experts with that `type`.
