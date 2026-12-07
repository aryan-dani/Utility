-- Unit groups the catalog. Topic is free text the admin types, and search matches it.
-- 008 stays as it was applied. This only adds columns and refreshes the search trigger.

ALTER TABLE video_resources
  ADD COLUMN IF NOT EXISTS unit text,
  ADD COLUMN IF NOT EXISTS topic text;

CREATE OR REPLACE FUNCTION video_resources_search_trigger() RETURNS trigger AS $$
BEGIN
  NEW.search_text := lower(normalize(concat_ws(' ',
    coalesce(NEW.title, ''),
    coalesce(NEW.channel, ''),
    coalesce(NEW.subject, ''),
    coalesce(NEW.topic, ''),
    coalesce(NEW.unit, ''),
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
  BEFORE INSERT OR UPDATE OF title, channel, subject, topic, unit, topic_unit, kind, language, youtube_id
  ON video_resources
  FOR EACH ROW EXECUTE FUNCTION video_resources_search_trigger();

UPDATE video_resources SET title = title;
