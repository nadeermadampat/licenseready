import { cleanSignup, readBody, saveSignup } from "./_lib/store.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const body = readBody(req);
  if (body?.company) return res.status(200).json({ ok: true }); // honeypot field: silently drop bots
  const signup = cleanSignup(body);
  if (!signup) return res.status(400).json({ error: "Please enter a valid email address." });
  try {
    await saveSignup(signup);
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error("waitlist save failed", err);
    return res.status(500).json({ error: "Something went wrong. Please try again." });
  }
}
