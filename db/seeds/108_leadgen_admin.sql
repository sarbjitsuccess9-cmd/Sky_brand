-- Admin-generated leads (workstream LG). INSERT IGNORE — live-safe, never overwrites what staff changed.

-- Leads per member per day, every plan gets some.
INSERT IGNORE INTO sky_lg_caps (cap_key, label, per_day, sort_order) VALUES
('spark',    'Spark',            2, 1),
('ignite',   'Ignite',           3, 2),
('ascend',   'Ascend',           5, 3),
('summit',   'Summit',           8, 4),
('titan',    'Titan',           12, 5),
('empire',   'Empire',          20, 6),
('vendor',   'B2B seller',       3, 7),
('retailer', 'Retail seller',    3, 8);

INSERT IGNORE INTO sky_feature_flags (flag_key, label, description, enabled, scope, is_system) VALUES
('leadgen_admin_leads', 'Sky-generated leads', 'Members see leads that Sky staff send them in the lead generator (claim, accept, decline). Switch off to pause all sends and hide the inbox.', 1, 'global', 1);

INSERT IGNORE INTO sky_lead_sources (source_key, label, sla_minutes, sort_order) VALUES
('leadgen_batch', 'Lead batch (sent to members)', 1440, 90);

INSERT IGNORE INTO sky_jobs (job_key, label, description, every_minutes, enabled, is_system) VALUES
('leadgen.batches', 'Lead batches', 'Sends scheduled lead batches, tops up live batches as daily caps reset, moves unaccepted assigned leads on, expires old leads.', 10, 1, 1);
