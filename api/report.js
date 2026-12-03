import { cleanReport, readBody, saveReport } from "./_lib/store.js";

// POST /api/report: "Report a problem" on a question in the iOS app.
// 204 saved (or a same-day duplicate, ignored) · 400 invalid (the app drops it) ·
// 429 daily limit / 500 error (the app keeps it and retries later).
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const report = cleanReport(readBody(req));
  if (!report) return res.status(400).json({ error: "invalid report" });
  try {
    if (!(await saveReport(report))) return res.status(429).json({ error: "daily limit reached" });
    return res.status(204).end();
  } catch (err) {
    console.error("report save failed", err);
    return res.status(500).json({ error: "save failed" });
  }
}
