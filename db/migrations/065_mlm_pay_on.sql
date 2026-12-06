-- Which leg's money does the FIRST (1:2) pair pay on? small = the smaller leg (the "1" of 1:2) · large = the bigger leg (the "2").
-- Default small, same as the mlmbiz template. Staff change it in Admin → MLM network → Plan rules until the owner confirms.
ALTER TABLE mlm_plan_settings ADD COLUMN IF NOT EXISTS pay_on ENUM('small','large') NOT NULL DEFAULT 'small' AFTER first_pair_ratio;
