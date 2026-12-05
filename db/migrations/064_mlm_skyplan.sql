-- SkyPlan files: money legs (binary value per product), leg capacity above 1 (unlimited first leg), more children per member. Additive.
ALTER TABLE mlmbiz_offers ADD COLUMN IF NOT EXISTS binary_value DECIMAL(12,2) NULL;           -- money this product adds to a leg
ALTER TABLE mlmbiz_members MODIFY COLUMN child_count INT NOT NULL DEFAULT 0;                   -- was TINYINT: an unlimited leg can hold many
-- uq_slot allowed only one child per (parent, side); legs can now be wider than 1, capacity is enforced when placing (programme row is locked).
ALTER TABLE mlmbiz_members DROP INDEX IF EXISTS uq_slot;
ALTER TABLE mlmbiz_members ADD INDEX IF NOT EXISTS idx_slot (program_id, parent_id, side);
