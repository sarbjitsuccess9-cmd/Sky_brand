-- Engine UI redesign: "back this idea" counter on the idea board (additive only).
ALTER TABLE eb_ideas ADD COLUMN IF NOT EXISTS votes INT NOT NULL DEFAULT 0;
