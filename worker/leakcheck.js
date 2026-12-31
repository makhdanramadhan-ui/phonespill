const URL_BASE = "https://leakcheck.io/api/public?check=";
const TIMEOUT_MS = 10_000;

export async function queryLeakCheck(query) {
  const response = await fetch(URL_BASE + encodeURIComponent(query), {
    headers: { "User-Agent": "phonespill", Accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`LeakCheck responded with HTTP ${response.status}`);
  const { success, error, sources } = await response.json();
  if (success) return sources;
  if (error === "Not found") return [];
  throw new Error(`LeakCheck: ${error}`);
}
