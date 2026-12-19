

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname);
const PORT = Number(process.env.PORT) || 3000;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8"
};

function sendError(res, code, title) {
  res.writeHead(code, { "Content-Type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${code} | Urban Threads</title>
    <body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#fffaf4;color:#17141c;font-family:system-ui,sans-serif;text-align:center;padding:2rem">
      <div><h1 style="font-size:3rem;margin:0">${code}</h1><p>${title}</p>
      <a href="/" style="display:inline-block;margin-top:1rem;padding:.8rem 1.4rem;background:#ff5d8f;color:#17141c;border-radius:12px;font-weight:700;text-decoration:none">Back home</a></div>
    </body></html>`);
}

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, `http://${req.headers.host || "localhost"}`).pathname);
  } catch {
    return sendError(res, 400, "That address could not be read.");
  }
  if (pathname === "/" || pathname.endsWith("/")) pathname += "index.html";

  const filePath = path.resolve(ROOT, `.${pathname}`);
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    return sendError(res, 403, "That file is outside this site.");
  }

  fs.stat(filePath, (error, stat) => {
    if (error || !stat.isFile()) return sendError(res, 404, "We could not find that page.");
    res.writeHead(200, {
      "Content-Type": MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-cache"
    });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(filePath).pipe(res);
  });
});


server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.log(`Port ${PORT} is already in use.`);
    console.log(`If the shop is already running, just open http://localhost:${PORT}`);
    console.log(`Otherwise free that port, or start on another one: set PORT=3001 && npm start`);
    process.exit(0);
  }
  console.error(error);
  process.exit(1);
});

server.listen(PORT, () => {
  console.log(`Urban Threads is running at http://localhost:${PORT}`);
});
