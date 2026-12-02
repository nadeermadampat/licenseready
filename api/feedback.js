import { cleanFeedback, readBody, saveFeedback } from "./_lib/store.js";

// POST /api/feedback: "What would help you pass?" from the iOS app.
// 204 saved · 400 invalid (the app drops it) · 429 daily limit / 500 error (the app retries later).
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const feedback = cleanFeedback(readBody(req));
  if (!feedback) return res.status(400).json({ error: "invalid feedback" });
  try {
    if (!(await saveFeedback(feedback))) return res.status(429).json({ error: "daily limit reached" });
    return res.status(204).end();
  } catch (err) {
    console.error("feedback save failed", err);
    return res.status(500).json({ error: "save failed" });
  }
}
