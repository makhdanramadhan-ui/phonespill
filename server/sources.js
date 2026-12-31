import { setTimeout as delay } from "node:timers/promises";

const TIMEOUT_MS = 20_000;
const LEAKCHECK_INTERVAL_MS = 1_100;
const CATALOGUE_TTL_MS = 24 * 60 * 60 * 1000;
const USER_AGENT = "phonespill (self-hosted breach lookup)";

let leakCheckQueue = Promise.resolve();
let catalogue = { expiresAt: 0, breaches: [] };

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`${new URL(url).hostname} responded with HTTP ${response.status}`);
  return response.json();
}

export function searchLeakCheck(query) {
  const request = leakCheckQueue.then(() =>
    fetchJson(`https://leakcheck.io/api/public?check=${encodeURIComponent(query)}`),
  );
  leakCheckQueue = request.catch(() => {}).then(() => delay(LEAKCHECK_INTERVAL_MS));
  return request.then(parseLeakCheck);
}

export function parseLeakCheck(body) {
  if (!body.success) {
    if (body.error === "Not found") return [];
    throw new Error(`leakcheck.io: ${body.error}`);
  }
  return body.sources.map(({ name, date }) => ({ name, date: date || null, dataClasses: [] }));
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
  if (Date.now() >= catalogue.expiresAt) {
    const breaches = await fetchJson("https://haveibeenpwned.com/api/v3/breaches");
    catalogue = { breaches, expiresAt: Date.now() + CATALOGUE_TTL_MS };
  }
  return catalogue.breaches;
}
