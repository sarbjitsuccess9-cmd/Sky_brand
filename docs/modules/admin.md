# Admin — Sky Brand staff console

Staff-only panel for running the marketplace and the Business Engine. Login: `/admin/login` (dev account
`admin@skybrand.in` / `admin1234`, a `users` row with `user_type = 'admin'`).

## Files
| Path | What |
|---|---|
| `src/app/admin/login/page.tsx` | Sign-in (uses `adminLoginAction` from `features/auth/actions`). Outside the protected layout. |
| `src/app/admin/(panel)/layout.tsx` | Night sidebar + topbar. `requireRole("admin")` guards every page below it. |
| `src/app/admin/(panel)/**/page.tsx` | One thin page per screen (list below). |
| `src/features/admin/queries.ts` | All admin reads (SQL). |
| `src/features/admin/actions.ts` | All admin writes. Each starts with `requireRole("admin")`, validates, writes, `revalidatePath("/admin", "layout")`, returns `{ ok, message, ts }`. |
| `src/features/admin/types.ts` | `ActionResult`, allowed enums (plans, doc/lead/meeting statuses, banner zones). |
| `src/features/admin/components/ActionForm.tsx` | `ActionForm` (submits through a transition, toasts the result, keeps typed values on errors), `SubmitButton`, `ConfirmButton` (two-click delete), `AutoSubmitSelect` (GET filters). |
| `src/features/admin/components/AdminUI.tsx` | `PageHeader`, `Panel`, `StatCard`, `Table`/`th`/`td`, `Pager`, `LinkTabs`, `Thumb`. |
| `src/features/admin/components/Charts.tsx` | SVG `AreaBarChart` (GMV line + order bars) and `StackedBars` (weekly sign-ups). |
| `src/features/admin/components/*Forms.tsx`, `ProductControls.tsx`, `EntrepreneurActions.tsx`, `DocumentReview.tsx`, `OrderStatusForm.tsx`, `AdminNav.tsx` | Client forms/controls per screen. |

## Screens → tables → actions
| Route | Tables | Actions |
|---|---|---|
| `/admin` | order_list, eb_vendor_list, client_list, user_registrations, partner_leads, eb_messages, eb_meetings, product_list, user_websites | — (KPIs, 30-day orders/GMV chart, 12-week sign-ups, top storefronts, order pipeline, activity feed) |
| `/admin/entrepreneurs` (+ `?q&plan&trial&verified&status&page`) | eb_vendor_list (+ products/revenue/site subqueries) | — |
| `/admin/entrepreneurs/[id]` | eb_vendor_list, user_websites, product_list, order_items, user_registrations, user_modules, user_advisors | `setEntrepreneurFlag` (verify/feature/activate), `changeEntrepreneurPlan` (plan, trial vs paid, end date), `extendTrial` (+N months) — the last two message the entrepreneur |
| `/admin/documents` (`?status=`) | user_registrations, registration_types | `updateRegistration` — approve/complete/reject (note required)/pending, registration number; sets `approved_at`; posts an `eb_messages` note |
| `/admin/products` (`?q&category&source&status&flag&page`) | product_list, product_image, category_list | `toggleProductFlag` (status/is_featured/is_trending/is_spotlight), `updateProductQuick` (price/MRP/stock), `deleteProduct` (soft: `delete_flag=1`), `createHouseProduct` (vendor_id & eb_vendor_id NULL, upload via `saveUpload`) |
| `/admin/orders` (`?status&source&q&page`), `/admin/orders/[id]` | order_list, order_items, order_status_log, order_tracking | `updateOrderStatus` — only moves allowed by `NEXT_STATUS`; writes `order_status_log.status` as the **numeric code string** (`"3"`), tracking id → `order_tracking`; COD delivered → paid |
| `/admin/banners` | banners | `saveBanner` (create/edit, image upload), `deleteBanner` |
| `/admin/categories` | category_list (`eb_vendor_id IS NULL`, `vendor_id = 0`) | `saveCategory`, `deleteCategory` (soft; blocked while products use it) |
| `/admin/business-types` | business_modules, user_modules | `toggleModuleFlag` (is_active/is_featured), `updateModule` |
| `/admin/plans` | subscription_plans, settings (`free_trial_months`, `trial_plan`) | `savePlan` (features = one per line → JSON array), `saveTrialSettings` |
| `/admin/meetings` (`?status=`) | eb_meetings, operations_advisors | `updateMeeting` (status, advisor, time; confirm/cancel messages the entrepreneur) |
| `/admin/messages` (`?u=<eb_vendor_list.id>`) | eb_messages | `replyMessage` (sender `team`, `staff_id = users.id`); opening a thread marks the entrepreneur's messages read |
| `/admin/leads` (`?interest&status&q`) | partner_leads | `updateLeadStatus` |
| `/admin/tutorials` | tutorials | `saveTutorial` (unique slug, thumbnail upload), `deleteTutorial` |
| `/admin/settings` | settings (always backtick `` `key` ``) | `saveSetting` (upsert), `deleteSetting` (core keys protected) |
| `/admin/newsletter` | newsletter_subscribers | `setSubscriberStatus` |

## Notes
- Sidebar badges come from `sidebarCounts()` (pending orders, pending documents, requested meetings, unread messages, new leads).
- The activity feed runs five small queries and merges them in TS — the legacy tables mix collations, so one `UNION` fails.
- Known ambiguity: `eb_messages.staff_id` holds an `operations_advisors.id` in seeds/wizard welcome messages but a `users.id` for admin replies, so the thread shows every team message as "Sky team".
- No new migrations — the panel works on existing tables plus `db/migrations/001` and `003`.
