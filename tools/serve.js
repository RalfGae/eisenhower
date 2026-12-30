"use strict";
// Minimal static server for local testing (npm run serve). No dependencies.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const port = Number(process.argv[2]) || 8000;
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml" };

http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  const file = path.normalize(path.join(root, url === "/" ? "index.html" : url));
  if(!file.startsWith(root + path.sep) || /[\\/](\.git|node_modules)[\\/]/.test(file)){ res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if(err){ res.writeHead(404).end("not found"); return; }
    res.writeHead(200, { "Content-Type": (types[path.extname(file)] || "application/octet-stream") + "; charset=utf-8", "Cache-Control": "no-store" });
    res.end(data);
  });
}).listen(port, "127.0.0.1", () => console.log(`Eisenhower on http://localhost:${port}`));
