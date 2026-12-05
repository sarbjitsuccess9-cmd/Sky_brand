-- MLM Business Builder v3: translatable ledger notes (note_key + note_params), and a pot for earnings held behind a qualification
-- gate ("a pair has been made", directs per leg, a rank) that are released the moment the member qualifies. Additive, idempotent.

ALTER TABLE mlmbiz_ledger
  ADD COLUMN IF NOT EXISTS note_key VARCHAR(80) NULL,      -- dictionary key (engine/messages/en.ts), e.g. note.cycles
  ADD COLUMN IF NOT EXISTS note_params VARCHAR(900) NULL;  -- JSON params for the key; _capped / _released = show those suffixes

CREATE TABLE IF NOT EXISTS mlmbiz_held (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  program_id INT NOT NULL,
  member_id INT NOT NULL,
  component VARCHAR(40) NOT NULL,               -- plan component id that earned it
  amount DECIMAL(14,2) NOT NULL,                -- what it would have paid (caps and boosts apply on release)
  volume DECIMAL(14,2) NULL,
  source_member_id INT NULL,
  idem_key VARCHAR(190) NOT NULL,               -- the key the payout will be written under (release adds ":rel")
  note_key VARCHAR(80) NOT NULL,
  note_params VARCHAR(900) NULL,
  gate_json VARCHAR(300) NOT NULL,              -- { requires, directs, rank, hold }
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_idem (program_id, idem_key),
  KEY idx_member (member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
