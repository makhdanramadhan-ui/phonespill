const LEAKCHECK_URL = "https://leakcheck.io/api/public";
const TIMEOUT_MS = 15_000;
const MAX_QUERY_LENGTH = 254;
const QUERY_PATTERN = /^(\d{4,15}|[^\s@]+@[^\s@]+\.[^\s@]+)$/;

function reply(status, body) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function readQuery(request) {
  const { query } = await request.json().catch(() => ({}));
  const isValid = typeof query === "string" && query.length <= MAX_QUERY_LENGTH && QUERY_PATTERN.test(query);
  return isValid ? query : null;
}

async function queryLeakCheck(query) {
  const response = await fetch(`${LEAKCHECK_URL}?check=${encodeURIComponent(query)}`, {
    headers: { "User-Agent": "phonespill", Accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`LeakCheck responded with HTTP ${response.status}`);
  const { success, error, sources } = await response.json();
  if (success) return sources;
  if (error === "Not found") return [];
  throw new Error(`LeakCheck: ${error}`);
}

export default {
  async fetch(request, env) {
    const { origin, pathname } = new URL(request.url);
    if (pathname !== "/api/leakcheck") return reply(404, { error: "Not found" });
    if (request.method !== "POST") return reply(405, { error: "Method not allowed" });
    if (request.headers.get("Origin") !== origin) return reply(403, { error: "Origin not allowed" });

    const visitor = request.headers.get("CF-Connecting-IP") ?? "local";
    const { success: isAllowed } = await env.LOOKUPS.limit({ key: visitor });
    if (!isAllowed) return reply(429, { error: "Too many requests" });

    const query = await readQuery(request);
    if (!query) return reply(400, { error: "Invalid query" });

    try {
      return reply(200, { sources: await queryLeakCheck(query) });
    } catch (error) {
      console.error(error.message);
      return reply(502, { error: "LeakCheck is unavailable" });
    }
  },
};
