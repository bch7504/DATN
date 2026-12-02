-- Keep class history and foreign keys; deletion is a separate marker from archive.
ALTER TABLE app.course_offerings ADD COLUMN deleted_at timestamptz;
ALTER TABLE app.course_offerings ADD CONSTRAINT deleted_course_is_inaccessible
    CHECK (deleted_at IS NULL OR (status = 'LOCKED' AND join_enabled = false));
