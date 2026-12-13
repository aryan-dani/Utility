ALTER TABLE user_notes ADD COLUMN body text;
ALTER TABLE user_notes ADD COLUMN revision integer NOT NULL DEFAULT 1 CHECK (revision > 0);

CREATE TABLE user_sync_receipts (
  user_id text NOT NULL,
  operation_id text NOT NULL,
  kind text NOT NULL,
  target_id text NOT NULL,
  request_hash text NOT NULL,
  revision integer,
  result_updated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(revision, result_updated_at) = 1),
  PRIMARY KEY (user_id, operation_id)
);

CREATE INDEX user_sync_receipts_target_idx
  ON user_sync_receipts (user_id, kind, target_id);

CREATE TABLE deleted_notes (
  user_id text NOT NULL,
  note_id text NOT NULL,
  deleted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, note_id)
);
