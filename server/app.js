import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { InputError, listCountries } from "./phone.js";

const PUBLIC_DIR = new URL("../public/", import.meta.url);
const MAX_BODY_BYTES = 2048;

const ASSETS = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/style.css": ["style.css", "text/css; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/particles.js": ["particles.js", "text/javascript; charset=utf-8"],
  "/fonts/hanken-grotesk.woff2": ["fonts/hanken-grotesk.woff2", "font/woff2"],
  "/fonts/source-serif.woff2": ["fonts/source-serif.woff2", "font/woff2"],
};

const SECURITY_HEADERS = {
  "Content-Security-Policy":
    "default-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-store",
};

function sendJson(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

function isLocalHost(request) {
  const { port } = request.socket.address();
  return [`localhost:${port}`, `127.0.0.1:${port}`].includes(request.headers.host);
}

async function readJson(request) {
  if (!request.headers["content-type"]?.startsWith("application/json")) {
    throw new InputError("Request must be JSON.");
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new InputError("Request is too large.");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new InputError("Invalid JSON.");
  }
}

async function route(request, response, lookup) {
  if (!isLocalHost(request)) return sendJson(response, 403, { error: "Host not allowed." });

  const { pathname } = new URL(request.url, "http://localhost");
  const endpoint = `${request.method} ${pathname}`;

  if (endpoint === "GET /api/countries") return sendJson(response, 200, listCountries());
  if (endpoint === "POST /api/lookup") {
    return sendJson(response, 200, await lookup(await readJson(request)));
  }
  if (request.method === "GET" && Object.hasOwn(ASSETS, pathname)) {
    const [file, type] = ASSETS[pathname];
    const content = await readFile(new URL(file, PUBLIC_DIR));
    response.writeHead(200, { "Content-Type": type });
    return response.end(content);
  }
  return sendJson(response, 404, { error: "Not found." });
}

export function createApp({ lookup }) {
  return createServer(async (request, response) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.setHeader(name, value);
    try {
      await route(request, response, lookup);
    } catch (error) {
      if (error instanceof InputError) return sendJson(response, 400, { error: error.message });
      console.error(error);
      sendJson(response, 502, { error: "Check failed, try again" });
    }
  });
}
