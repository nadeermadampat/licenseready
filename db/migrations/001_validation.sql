-- Neon Postgres schema. The API (api/_lib/store.js) also creates these tables automatically on first use.

CREATE TABLE IF NOT EXISTS events (
  id          BIGSERIAL PRIMARY KEY,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  session_id  TEXT NOT NULL,
  name        TEXT NOT NULL,          -- page_view | quiz_start | quiz_complete | signup | preorder_click
  score       INT,                    -- quiz_complete only (0-100)
  utm_source  TEXT,
  utm_medium  TEXT,
  utm_campaign TEXT,
  referrer    TEXT
);
CREATE INDEX IF NOT EXISTS events_name_idx ON events (name, created_at);

CREATE TABLE IF NOT EXISTS waitlist (
  id          BIGSERIAL PRIMARY KEY,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  email       TEXT NOT NULL UNIQUE,
  session_id  TEXT,
  score       INT,
  exam_date   TEXT,                   -- self-reported: <30d | 1-3m | 3m+ | unsure
  interview_ok BOOLEAN NOT NULL DEFAULT false,
  utm_source  TEXT,
  utm_campaign TEXT
);
