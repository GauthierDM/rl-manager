// Serveur local : le jeu avec un faux compte, sans Supabase. node tests/browser/server.mjs, puis http://localhost:5178
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
const root = join(import.meta.dirname, "../..");
export const port = Number(process.env.PORT) || 5178;
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webmanifest": "application/manifest+json" };
createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/") p = "/index.html";
  if (p === "/src/infra/supabase/client.js") p = "/tests/browser/fakeClient.js";
  try {
    const file = normalize(join(root, p));
    if (!file.startsWith(root)) throw 0;
    const body = await readFile(file);
    res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    res.end(body);
  } catch { res.writeHead(404).end(); }
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}`));
