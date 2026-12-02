-- App feedback: "What would help you pass?" from the iOS app (POST /api/feedback).
-- 002 is reserved for question reports (POST /api/report). Run by hand; idempotent.
-- No personal data: install_id is a random per-install id; the API strips links and emails from note.

CREATE TABLE IF NOT EXISTS feedback (
  id            BIGSERIAL PRIMARY KEY,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  install_id    TEXT NOT NULL,
  wants         TEXT[] NOT NULL DEFAULT '{}', -- more_questions | explanations | audio | flashcards | study_plan | other_license
  note          TEXT,                         -- optional free text, max 500 chars
  source        TEXT,                         -- home | settings
  pack_id       TEXT,
  pack_version  TEXT,
  app_version   TEXT,
  platform      TEXT                          -- ios | web
);
CREATE INDEX IF NOT EXISTS feedback_install_idx ON feedback (install_id, created_at);
CREATE INDEX IF NOT EXISTS feedback_created_idx ON feedback (created_at);

-- Handy read-only queries:
--   Top requests:   SELECT w, count(*) FROM feedback, unnest(wants) AS w GROUP BY w ORDER BY 2 DESC;
--   Latest notes:   SELECT created_at, wants, note FROM feedback WHERE note IS NOT NULL ORDER BY created_at DESC LIMIT 50;
