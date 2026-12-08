-- Private vector marks; never update the published PDF or the AI index.
CREATE TABLE app.course_material_page_annotations (
    student_id UUID NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
    document_id UUID NOT NULL REFERENCES app.documents(id) ON DELETE CASCADE,
    document_version INTEGER NOT NULL CHECK (document_version > 0),
    page_number INTEGER NOT NULL CHECK (page_number > 0),
    revision BIGINT NOT NULL CHECK (revision > 0),
    marks_json JSONB NOT NULL CHECK (jsonb_typeof(marks_json) = 'array'),
    updated_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (student_id, document_id, document_version, page_number)
);

-- Shared Supabase uses a separate Java runtime role; local DBs may use only the owner.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'studyflow_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON app.course_material_page_annotations TO studyflow_app;
    END IF;
END
$$;
