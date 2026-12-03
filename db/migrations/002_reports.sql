-- Question reports: "Report a problem" from the iOS app (POST /api/report).
-- Run by hand; idempotent (safe to run again). The API does not create this table.
-- No personal data: install_id is a random per-install id; the API strips links and emails from note.

CREATE TABLE IF NOT EXISTS question_reports (
  id            BIGSERIAL PRIMARY KEY,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  install_id    TEXT NOT NULL,
  pack_id       TEXT NOT NULL,                 -- e.g. tx-lah
  pack_version  TEXT,                          -- content version the user saw, e.g. 0.2.0
  question_id   TEXT NOT NULL,                 -- e.g. LTY012
  reason        TEXT NOT NULL,                 -- wrong_answer | unclear | typo | outdated | other
  note          TEXT,                          -- optional free text, max 500 chars
  app_version   TEXT,
  platform      TEXT,                          -- ios | web
  status        TEXT NOT NULL DEFAULT 'new',   -- reviewer workflow: new | fixed | no_change | duplicate
  reviewed_at   TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS question_reports_install_idx ON question_reports (install_id, created_at);
CREATE INDEX IF NOT EXISTS question_reports_question_idx ON question_reports (pack_id, question_id);
CREATE INDEX IF NOT EXISTS question_reports_status_idx ON question_reports (status, created_at);

-- Handy read-only queries:
--   Open queue, most-reported first:
--     SELECT pack_id, question_id, count(*) AS reports, array_agg(DISTINCT reason) AS reasons, max(created_at) AS latest
--     FROM question_reports WHERE status = 'new' GROUP BY 1, 2 ORDER BY reports DESC, latest DESC;
--   Notes for one question:
--     SELECT created_at, reason, note, pack_version FROM question_reports WHERE question_id = 'LTY012' ORDER BY created_at DESC;
-- Reviewer updates (DML, run by the owner):
--     UPDATE question_reports SET status = 'fixed', reviewed_at = now() WHERE question_id = 'LTY012' AND status = 'new';
