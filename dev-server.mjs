// Local preview only: serves /public and routes /api/* to the same handlers Vercel runs.
// Usage: npm run dev   (then open http://localhost:3000)

import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

process.chdir(dirname(fileURLToPath(import.meta.url))); // run from anywhere

const PORT = Number(process.env.PORT) || 3000;
const ROOT = join(process.cwd(), "public");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8" };

function wrapRes(res) {
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (obj) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(obj)); return res; };
  return res;
}

async function handleApi(req, res, name) {
  if (!/^[a-z-]+$/.test(name)) return wrapRes(res).status(404).json({ error: "not found" });
  let raw = "";
  for await (const chunk of req) raw += chunk;
  try { req.body = raw ? JSON.parse(raw) : undefined; } catch { req.body = raw; }
  try {
    const mod = await import(pathToFileURL(join(process.cwd(), "api", `${name}.js`)).href);
    await mod.default(req, wrapRes(res));
  } catch (err) {
    if (err.code === "ERR_MODULE_NOT_FOUND") return wrapRes(res).status(404).json({ error: "not found" });
    console.error(err);
    wrapRes(res).status(500).json({ error: "server error" });
  }
}

async function handleStatic(req, res, path) {
  let file = normalize(join(ROOT, decodeURIComponent(path)));
  if (!file.startsWith(ROOT)) { res.statusCode = 403; return res.end(); }
  try {
    const s = await stat(file).catch(() => null);
    if (s?.isDirectory()) file = join(file, "index.html");
    else if (!s && !extname(file)) file += ".html"; // cleanUrls, like vercel.json
    const data = await readFile(file);
    res.setHeader("Content-Type", TYPES[extname(file)] || "application/octet-stream");
    res.end(data);
  } catch {
    res.statusCode = 404;
    const page = await readFile(join(ROOT, "404.html")).catch(() => null);
    if (page) res.setHeader("Content-Type", TYPES[".html"]);
    res.end(page || "Not found");
  }
}

// Apply the site-wide headers from vercel.json so local preview matches production (incl. CSP).
const GLOBAL_HEADERS = (JSON.parse(await readFile("vercel.json", "utf8")).headers || [])
  .filter((h) => h.source === "/(.*)").flatMap((h) => h.headers);

createServer((req, res) => {
  for (const h of GLOBAL_HEADERS) res.setHeader(h.key, h.value);
  const { pathname } = new URL(req.url, `http://localhost:${PORT}`);
  const api = pathname.match(/^\/api\/([^/]+)\/?$/);
  if (api) return handleApi(req, res, api[1]);
  return handleStatic(req, res, pathname);
}).listen(PORT, () => console.log(`Validation site on http://localhost:${PORT} (local storage: .data/)`));
