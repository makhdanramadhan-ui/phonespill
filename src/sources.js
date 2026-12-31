const TIMEOUT_MS = 20_000;
const LEAKCHECK_INTERVAL_MS = 1_100;

let leakCheckQueue = Promise.resolve();
let catalogue = null;

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function fetchJson(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`${url} responded with HTTP ${response.status}`);
  return response.json();
}

export function searchLeakCheck(query) {
  const request = leakCheckQueue.then(() =>
    fetchJson("/api/leakcheck", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query }),
    }),
  );
  leakCheckQueue = request.catch(() => {}).then(() => delay(LEAKCHECK_INTERVAL_MS));
  return request.then(({ sources }) =>
    sources.map(({ name, date }) => ({ name, date: date || null, dataClasses: [] })),
  );
}

export async function searchXposedOrNot(email) {
  return parseXposedOrNot(
    await fetchJson(`https://api.xposedornot.com/v1/breach-analytics?email=${encodeURIComponent(email)}`),
  );
}

export function parseXposedOrNot(body) {
  const breaches = body.ExposedBreaches?.breaches_details ?? [];
  return breaches.map((breach) => ({
    name: breach.domain || breach.breach,
    date: breach.xposed_date || null,
    dataClasses: breach.xposed_data.split(";").filter(Boolean),
    url: `https://xposedornot.com/breach/${encodeURIComponent(breach.breach)}`,
  }));
}

export async function loadCatalogue() {
  catalogue ??= await fetchJson("https://haveibeenpwned.com/api/v3/breaches");
  return catalogue;
}
