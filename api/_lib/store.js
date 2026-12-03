// Storage for the validation API.
// - With DATABASE_URL set (Vercel + Neon): writes to Postgres.
// - Without it (local dev): appends JSON lines to .data/*.jsonl.

import { appendFile, mkdir } from "node:fs/promises";

const EVENT_NAMES = new Set(["page_view", "quiz_start", "quiz_complete", "signup", "preorder_click", "sample_answer"]);
const EXAM_DATES = new Set(["<30d", "1-3m", "3m+", "unsure"]);

let sqlPromise;
let schemaReady;

async function getSql() {
  if (!process.env.DATABASE_URL) return null;
  if (!sqlPromise) {
    sqlPromise = import("@neondatabase/serverless").then(({ neon }) => neon(process.env.DATABASE_URL));
  }
  const sql = await sqlPromise;
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS events (
        id BIGSERIAL PRIMARY KEY, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        session_id TEXT NOT NULL, name TEXT NOT NULL, score INT,
        utm_source TEXT, utm_medium TEXT, utm_campaign TEXT, referrer TEXT)`;
      await sql`CREATE TABLE IF NOT EXISTS waitlist (
        id BIGSERIAL PRIMARY KEY, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        email TEXT NOT NULL UNIQUE, session_id TEXT, score INT, exam_date TEXT,
        interview_ok BOOLEAN NOT NULL DEFAULT false, utm_source TEXT, utm_campaign TEXT)`;
    })().catch((e) => { schemaReady = undefined; throw e; });
  }
  await schemaReady;
  return sql;
}

async function appendLocal(file, row) {
  // Vercel's filesystem is read-only: fail with a clear message instead of an EROFS error.
  if (process.env.VERCEL) throw new Error("DATABASE_URL is not set for this Vercel environment");
  await mkdir(".data", { recursive: true });
  await appendFile(`.data/${file}.jsonl`, JSON.stringify({ created_at: new Date().toISOString(), ...row }) + "\n");
}

const str = (v, max = 200) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const score = (v) => (Number.isInteger(v) && v >= 0 && v <= 100 ? v : null);

export function cleanEvent(body) {
  const name = str(body?.name, 40);
  const session_id = str(body?.session_id, 64);
  if (!name || !EVENT_NAMES.has(name) || !session_id) return null;
  return {
    session_id, name,
    score: score(body.score),
    utm_source: str(body.utm_source, 100),
    utm_medium: str(body.utm_medium, 100),
    utm_campaign: str(body.utm_campaign, 100),
    referrer: str(body.referrer, 300)
  };
}

export function cleanSignup(body) {
  const email = str(body?.email, 254)?.toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return null;
  const exam_date = str(body.exam_date, 10);
  return {
    email,
    session_id: str(body.session_id, 64),
    score: score(body.score),
    exam_date: exam_date && EXAM_DATES.has(exam_date) ? exam_date : null,
    interview_ok: body.interview_ok === true,
    utm_source: str(body.utm_source, 100),
    utm_campaign: str(body.utm_campaign, 100)
  };
}

export async function saveEvent(e) {
  const sql = await getSql();
  if (!sql) return appendLocal("events", e);
  await sql`INSERT INTO events (session_id, name, score, utm_source, utm_medium, utm_campaign, referrer)
            VALUES (${e.session_id}, ${e.name}, ${e.score}, ${e.utm_source}, ${e.utm_medium}, ${e.utm_campaign}, ${e.referrer})`;
}

export async function saveSignup(s) {
  const sql = await getSql();
  if (!sql) return appendLocal("waitlist", s);
  await sql`INSERT INTO waitlist (email, session_id, score, exam_date, interview_ok, utm_source, utm_campaign)
            VALUES (${s.email}, ${s.session_id}, ${s.score}, ${s.exam_date}, ${s.interview_ok}, ${s.utm_source}, ${s.utm_campaign})
            ON CONFLICT (email) DO UPDATE SET
              score = COALESCE(EXCLUDED.score, waitlist.score),
              exam_date = COALESCE(EXCLUDED.exam_date, waitlist.exam_date),
              interview_ok = waitlist.interview_ok OR EXCLUDED.interview_ok`;
}

// --- App feedback ("What would help you pass?", iOS app) -------------------------------
// Table: db/migrations/003_feedback.sql (run by hand; not auto-created).

export const FEEDBACK_WANTS = new Set(["more_questions", "explanations", "audio", "flashcards", "study_plan", "other_license"]);
const FEEDBACK_SOURCES = new Set(["home", "settings"]);
const PLATFORMS = new Set(["ios", "web"]);
export const FEEDBACK_DAILY_LIMIT = 5;

/** Removes links and email addresses so free text can't carry contact details or spam. */
export function scrubNote(text) {
  return text
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, "[link]")
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]{2,}/g, "[email]");
}

export function cleanFeedback(body) {
  const install_id = str(body?.install_id, 64);
  if (!install_id || !Array.isArray(body.wants)) return null;
  const wants = [...new Set(body.wants.filter((w) => typeof w === "string" && FEEDBACK_WANTS.has(w)))];
  const raw = str(body.note, 500);
  const note = raw ? scrubNote(raw) : null;
  if (wants.length === 0 && !note) return null;
  const source = str(body.source, 20);
  const platform = str(body.platform, 10);
  return {
    install_id,
    wants,
    note,
    source: source && FEEDBACK_SOURCES.has(source) ? source : null,
    pack_id: str(body.pack_id, 40),
    pack_version: str(body.pack_version, 20),
    app_version: str(body.app_version, 20),
    platform: platform && PLATFORMS.has(platform) ? platform : null
  };
}

/** Saves feedback. Returns false (nothing saved) once an install hits the daily limit. */
export async function saveFeedback(f) {
  const sql = await getSql();
  if (!sql) {
    await appendLocal("feedback", f);
    return true;
  }
  const [{ n }] = await sql`SELECT count(*)::int AS n FROM feedback
                            WHERE install_id = ${f.install_id} AND created_at > now() - interval '1 day'`;
  if (n >= FEEDBACK_DAILY_LIMIT) return false;
  await sql`INSERT INTO feedback (install_id, wants, note, source, pack_id, pack_version, app_version, platform)
            VALUES (${f.install_id}, ${f.wants}, ${f.note}, ${f.source}, ${f.pack_id}, ${f.pack_version}, ${f.app_version}, ${f.platform})`;
  return true;
}

// --- Question reports ("Report a problem", iOS app) ------------------------------------
// Table: db/migrations/002_reports.sql (run by hand; not auto-created). Until it exists,
// inserts fail with 500 and reports stay queued on devices.

export const REPORT_REASONS = new Set(["wrong_answer", "unclear", "typo", "outdated", "other"]);
export const REPORT_DAILY_LIMIT = 20;
const ID = /^[A-Za-z0-9_-]+$/;

export function cleanReport(body) {
  const install_id = str(body?.install_id, 64);
  const pack_id = str(body?.pack_id, 40);
  const question_id = str(body?.question_id, 40);
  const reason = str(body?.reason, 20);
  if (!install_id || !pack_id || !question_id || !reason) return null;
  if (!ID.test(pack_id) || !ID.test(question_id) || !REPORT_REASONS.has(reason)) return null;
  const raw = str(body.note, 500);
  const platform = str(body.platform, 10);
  return {
    install_id,
    pack_id,
    pack_version: str(body.pack_version, 20),
    question_id,
    reason,
    note: raw ? scrubNote(raw) : null,
    app_version: str(body.app_version, 20),
    platform: platform && PLATFORMS.has(platform) ? platform : null
  };
}

/**
 * Saves a report. Returns false (nothing saved) once an install hits the daily limit.
 * A repeat of the same install + question + reason within a day is accepted but not stored
 * again, so outbox retries and double taps don't inflate the reviewer queue.
 */
export async function saveReport(r) {
  const sql = await getSql();
  if (!sql) {
    await appendLocal("reports", r);
    return true;
  }
  const [{ n, dup }] = await sql`SELECT count(*)::int AS n,
      count(*) FILTER (WHERE question_id = ${r.question_id} AND reason = ${r.reason})::int AS dup
    FROM question_reports
    WHERE install_id = ${r.install_id} AND created_at > now() - interval '1 day'`;
  if (dup > 0) return true;
  if (n >= REPORT_DAILY_LIMIT) return false;
  await sql`INSERT INTO question_reports
              (install_id, pack_id, pack_version, question_id, reason, note, app_version, platform)
            VALUES (${r.install_id}, ${r.pack_id}, ${r.pack_version}, ${r.question_id}, ${r.reason},
                    ${r.note}, ${r.app_version}, ${r.platform})`;
  return true;
}

export function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") { try { return JSON.parse(req.body); } catch { return null; } }
  return null;
}
