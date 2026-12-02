ALTER TABLE reports ADD COLUMN ip TEXT;
ALTER TABLE reports ADD COLUMN created TEXT;
ALTER TABLE reports ADD COLUMN updated TEXT;

UPDATE reports
SET created = created_at,
    updated = COALESCE(photo_delete_requested_at, reviewed_at, created_at);

CREATE TRIGGER reports_set_times_on_insert AFTER INSERT ON reports
BEGIN
  UPDATE reports SET created = NEW.created_at, updated = NEW.created_at WHERE id = NEW.id;
END;

CREATE TRIGGER reports_set_time_on_update
AFTER UPDATE OF kind, name, address, source_url, photo_key, photo_bytes, upload_day,
                status, reviewed_at, reviewed_by, photo_delete_requested_at, verified_reference, ip ON reports
BEGIN
  UPDATE reports SET updated = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;
