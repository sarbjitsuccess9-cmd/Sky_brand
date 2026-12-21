# Business models (Round 11): when "add to cart" doesn't fit

A business picks **how it sells** on wizard step 4 ("How it works"; also Engine → Offers → "How you sell"). The business type chosen on step 1
pre-ticks the matching cards (`suggestPlatforms()` in `src/features/onboarding/data.ts`: travel agency → Travel + Hotels; clinic → Appointments; event company → Tickets…).
Launch (and `/engine/setup`) stores the result in `sky_biz_models` (`modelsFor(platforms)`).

| Model key | Wizard card | Offer kind | Customer does | Owner does |
|---|---|---|---|---|
| `shop` | E-commerce, B2B, Retail… | – | add to cart, checkout (unchanged) | products, orders |
| `route` | Travel & transport | `route` | pick departure, class, passengers (name/age/gender), seats numbered | routes, bulk departures + fares per class, delay/cancel, manifest, boarding check-in |
| `stay` | Hotels, rentals & venues | `room` | pick dates → server checks availability and price (seasons, min stay) | room types, units, seasonal prices |
| `slots` | Appointments & classes | `service` | pick a day → only free times shown | weekly hours, length, gap, lead time, capacity |
| `tickets` | Events & tickets | `event` | pick session, ticket type, qty → code + QR | sessions, ticket prices, capacity, gate check |
| `quotes` | Quotes & bulk orders | `quote` | send specs | send price + note + valid until; customer accepts/declines |
| `listings` | Listings & enquiries | `listing` | enquire, optional visit date | answer enquiries |
| `portfolio` | Portfolio & resume | – | read page, print resume, message | `/engine/portfolio` |
| `menu` | Food & menu orders | `menu` | tap dishes, choose dine-in / pickup / delivery, send order (prices recomputed on the server) | menu as text lines (`name \| price \| veg \| category \| note`), accept order, mark served |
| `plans` | Memberships & subscriptions | `plan` | pick a start date and join | price, period (week–year), joining fee, trial days, benefits; activate, renew one period, end |
| `auctions` | Auctions & tenders | `auction` | place a bid (min = start or top + raise); tender bids are sealed | closing time, reserve, show-bids; award the top bid or any bid; award creates a booking |
| `donations` | Donations & crowdfunding | `campaign` | pledge an amount (preset or any), may hide name | goal, last day, amounts; "Mark received" moves a pledge into the received total |

## Round 12 additions (migration 210, seed 211)
Four more kinds on the same tables: `menu`, `plan`, `auction`, `campaign` (offer `kind` is VARCHAR(12)). Menu items live in `sky_offers.data.items`; plan period/benefits, auction
`ends_at/step/reserve/tender/closed`, campaign `goal/ends_on/amounts` all live in `data` JSON. Menu orders, memberships, pledges and awarded lots are `sky_bookings` rows (`kind` menu/plan/campaign/auction).
Only bids need a new table: `sky_bids` (offer, bidder name/phone, amount, status live|won|void). Reads for these are in `more.ts` (`campaignStats`, `auctionView`, `listBids`) and
tolerate a missing table. Public forms: `components/OfferExtras.tsx` (`MenuOrder`, `PlanJoin`, `Donate`, `BidBox`); owner panels: `components/ExtraPanels.tsx` (`AuctionPanel`, `CampaignPanel`).
Status words per kind come from `statusWord()` (a kitchen "accepts" an order; a pledge is "received"). Saving the first offer of a kind switches that model on for the owner.
Limits: bids are a promise, not a binding contract, and bidders are not verified; no deposits, no last-minute extension; menu orders have no kitchen printer, rider tracking or table map;
memberships do not auto-charge or meter usage (the owner presses Renew); donations record pledges only, no money moves on the site and no tax receipts are issued.

## Tables (migration 200)
`sky_biz_models`, `sky_offers`, `sky_offer_slots` (departures/sessions, `fares` JSON per tier), `sky_bookings` (code `SB-XXXXXXX`, status machine
requested → confirmed → checked_in → completed | cancelled; quotes: requested → quoted → accepted | declined), `sky_portfolios`. Seed 201: six service-catalogue rows + target keywords.

## Code
`src/features/models/` — `models.ts` (catalogue, isomorphic), `calc.ts` (IST dates/prices), `server.ts` (queries, `stayQuote`, `daySlots`), `actions.ts`
(engine + public actions), `seo.tsx` (JSON-LD: Trip, HotelRoom, Event, Service, Product), `components/*`. Portfolio: `src/features/portfolio/`.

## Routes
Engine: `/engine/offers`, `/engine/offers/[id|new?kind=]`, `/engine/bookings[?slot=&status=]`, `/engine/portfolio`.
Public: `/store/<slug>/o/<offer>` (booking form per kind; offers block injected after the hero by `withOffers()` in the store page — render-only, never saved),
`/booking/<code>` (status, QR via `qrcode`, delay/cancel notices, quote accept/decline, cancel with last-4-phone check, noindex),
`/p/<slug>` (portfolio, ProfilePage JSON-LD), `/p/<slug>/resume` (A4 print page). Sitemap kinds `offers`, `portfolios`.
Store sub-domains also rewrite `/o/*` (src/proxy.ts); `/booking/*` redirects to the main site like other non-store paths.

## Guarantees and limits (be honest with customers)
- **No double selling:** `createBookingAction` runs in a transaction that locks the offer row; seats, rooms and slots are counted from held bookings (requested/confirmed/checked_in/accepted).
- **Bookings are requests.** Nothing is paid on the site; amounts are recorded for the owner (they collect payment themselves). Auto-confirm is optional per offer.
- Gate/boarding codes work once. Cancelling a departure marks its open bookings cancelled and notifies nobody automatically except through the booking page and the owner's list.
- Public booking: rate-limited per IP, honeypot field `website`, only published non-sample stores, owner id always taken from the offer row.
- Portfolio contact details are hidden unless the owner ticks "Show"; otherwise visitors use a message form that lands in `sky_store_enquiries`.
- Booking-style stores: the wizard preview and the store hero buttons use the model's words ("Book seats", "Get tickets"…) via `bookWord()` (OffersSection.tsx) when the store has offers and no products; every `#shop` link then lands on the offers block.
- **Not built:** live vehicle tracking, GDS/airline reservation systems, seat maps, multi-leg (A→B→C) segment inventory, ride-hailing dispatch,
  metered subscriptions, regulated-commerce checks (age/prescription), per-booking online payment capture, calendar sync with other booking sites.
