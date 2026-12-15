-- PX (live-safe, re-runnable): coupons permission module for existing roles, feature switches, plan-expiry settings, the expiry job.
-- Roles that could already see/edit "plans" get the same on "coupons" (Owner / Super admin are all-module roles and need nothing).
INSERT IGNORE INTO sky_admin_role_perms (role_id, module, can_view, can_edit, can_delete, can_export)
SELECT role_id, 'coupons', can_view, can_edit, can_delete, can_export FROM sky_admin_role_perms WHERE module = 'plans';

INSERT IGNORE INTO sky_feature_flags (flag_key, label, description, enabled, scope, is_system) VALUES
 ('coupons', 'Coupons & promo codes', 'Master switch for DB-backed coupon codes at checkout, plan purchase and renewal (the built-in SKYFIRST code is unaffected).', 1, 'global', 1),
 ('plan_auto_downgrade', 'Auto-downgrade lapsed plans', 'When a paid plan or grant has been over for longer than the grace period, move the account to the downgrade plan until it is renewed. Off = the job only sends reminders.', 1, 'engine', 1),
 ('plan_expiry_banner', 'Plan-expiry banner', 'Show the "your plan is ending / has ended" banner with a renew button in the Engine.', 1, 'engine', 1);

INSERT IGNORE INTO settings (`key`, `value`) VALUES
 ('plan_grace_days', '3'),
 ('plan_downgrade_to', 'starter'),
 ('plan_banner_days', '7'),
 ('coupon_rate_limit', '12');

INSERT IGNORE INTO sky_jobs (job_key, label, description, every_minutes, enabled, next_run_at) VALUES
 ('plans.expiry', 'Plan expiry: grace, downgrade and grants', 'Ends plan grants, moves accounts whose plan ended more than the grace period ago to the downgrade plan, and expires stale coupon holds. Reminders (3 days / 1 day / ended) come from the notification sweep.', 60, 1, NULL);
