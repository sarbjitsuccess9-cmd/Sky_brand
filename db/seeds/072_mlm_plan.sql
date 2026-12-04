-- Sky's own MLM plan (re-runnable): binary, 1:1 matching, unlimited, direct bonus where a product has one, spill earns.
INSERT IGNORE INTO mlm_plan_settings (plan_key, label, plan_type, ratio, daily_cap, cap_rule, direct_eligible, spill_eligible, placement, example_left, example_right)
VALUES ('sky_binary', 'Sky 1:1 Binary', 'binary', '1:1', NULL, 'carry', 1, 1, 'auto', 800, 900);
