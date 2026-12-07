-- YouTube catalog, votes, reports, saves, and student requests.
-- Search uses pg_trgm (any script, including IME), not english tsvector.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS video_resources (
  id text PRIMARY KEY,
  youtube_id char(11) NOT NULL,
  title text NOT NULL,
  channel text NOT NULL DEFAULT '',
  thumbnail_url text NOT NULL,
  academic_year varchar(16) NOT NULL,
  branch varchar(32) NOT NULL,
  semester integer NOT NULL,
  subject text NOT NULL,
  topic_unit text,
  kind varchar(32) NOT NULL,
  language varchar(16) NOT NULL DEFAULT 'en',
  added_by text,
  upvotes integer NOT NULL DEFAULT 0,
  report_count integer NOT NULL DEFAULT 0,
  status varchar(16) NOT NULL DEFAULT 'visible',
  search_text text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT video_resources_kind_chk CHECK (
    kind IN ('concept', 'numericals', 'revision', 'full-lecture', 'crash-course')
  ),
  CONSTRAINT video_resources_status_chk CHECK (status IN ('visible', 'hidden')),
  CONSTRAINT video_resources_semester_chk CHECK (semester BETWEEN 1 AND 8)
);

CREATE UNIQUE INDEX IF NOT EXISTS video_resources_slot_idx
  ON video_resources (youtube_id, academic_year, branch, semester, subject);

CREATE INDEX IF NOT EXISTS video_resources_scope_idx
  ON video_resources (academic_year, branch, semester, status);

CREATE INDEX IF NOT EXISTS video_resources_search_trgm
  ON video_resources USING gin (search_text gin_trgm_ops);

CREATE OR REPLACE FUNCTION video_resources_search_trigger() RETURNS trigger AS $$
BEGIN
  NEW.search_text := lower(normalize(concat_ws(' ',
    coalesce(NEW.title, ''),
    coalesce(NEW.channel, ''),
    coalesce(NEW.subject, ''),
    coalesce(NEW.topic_unit, ''),
    coalesce(NEW.kind, ''),
    coalesce(NEW.language, ''),
    coalesce(NEW.youtube_id, '')
  ), NFC));
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS video_resources_search ON video_resources;
CREATE TRIGGER video_resources_search
  BEFORE INSERT OR UPDATE OF title, channel, subject, topic_unit, kind, language, youtube_id
  ON video_resources
  FOR EACH ROW EXECUTE FUNCTION video_resources_search_trigger();

CREATE TABLE IF NOT EXISTS video_votes (
  id text PRIMARY KEY,
  video_id text NOT NULL REFERENCES video_resources(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS video_votes_user_video_idx
  ON video_votes (user_id, video_id);

CREATE TABLE IF NOT EXISTS video_reports (
  id text PRIMARY KEY,
  video_id text NOT NULL REFERENCES video_resources(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS video_reports_user_video_idx
  ON video_reports (user_id, video_id);

CREATE TABLE IF NOT EXISTS video_saves (
  id text PRIMARY KEY,
  video_id text NOT NULL REFERENCES video_resources(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS video_saves_user_video_idx
  ON video_saves (user_id, video_id);

CREATE TABLE IF NOT EXISTS video_requests (
  id text PRIMARY KEY,
  user_id text NOT NULL,
  academic_year varchar(16) NOT NULL,
  branch varchar(32) NOT NULL,
  semester integer NOT NULL,
  subject text,
  topic text NOT NULL,
  note text,
  youtube_url text,
  status varchar(16) NOT NULL DEFAULT 'open',
  fulfilled_video_id text REFERENCES video_resources(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT video_requests_status_chk CHECK (status IN ('open', 'posted', 'declined')),
  CONSTRAINT video_requests_semester_chk CHECK (semester BETWEEN 1 AND 8)
);
CREATE INDEX IF NOT EXISTS video_requests_user_idx
  ON video_requests (user_id, created_at);
CREATE INDEX IF NOT EXISTS video_requests_status_idx
  ON video_requests (status, created_at);
