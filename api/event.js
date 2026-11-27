import { cleanEvent, readBody, saveEvent } from "./_lib/store.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const event = cleanEvent(readBody(req));
  if (!event) return res.status(400).json({ error: "invalid event" });
  try {
    await saveEvent(event);
    return res.status(204).end();
  } catch (err) {
    console.error("event save failed", err);
    return res.status(500).json({ error: "save failed" });
  }
}
