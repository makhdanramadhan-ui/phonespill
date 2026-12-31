import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import worker from "../worker/index.js";

const ORIGIN = "https://phonespill.example";

afterEach(() => mock.restoreAll());

function stubLeakCheck(body, status = 200) {
  return mock.method(globalThis, "fetch", async () => Response.json(body, { status }));
}

function send({ query = "6281234567890", origin = ORIGIN, method = "POST", isAllowed = true } = {}) {
  const request = new Request(`${ORIGIN}/api/leakcheck`, {
    method,
    headers: { Origin: origin },
    ...(method === "POST" && { body: JSON.stringify({ query }) }),
  });
  return worker.fetch(request, { LOOKUPS: { limit: async () => ({ success: isAllowed }) } });
}

test("returns only breach names and dates", async () => {
  const sources = [{ name: "Shop", date: "2020-01" }];
  stubLeakCheck({ success: true, found: 1, fields: ["password"], sources });
  const response = await send();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { sources });
});

test("distinguishes an empty answer from a LeakCheck failure", async () => {
  mock.method(console, "error", () => {});
  stubLeakCheck({ success: false, error: "Not found" });
  assert.deepEqual(await (await send()).json(), { sources: [] });
  stubLeakCheck({ success: false, error: "Limit reached" });
  assert.equal((await send()).status, 502);
  stubLeakCheck({}, 429);
  assert.equal((await send()).status, 502);
});

test("rejects unwanted requests without contacting LeakCheck", async () => {
  const upstream = stubLeakCheck({ success: true, sources: [] });
  assert.equal((await send({ origin: "https://other.example" })).status, 403);
  assert.equal((await send({ method: "GET" })).status, 405);
  assert.equal((await send({ isAllowed: false })).status, 429);
  for (const query of ["username", "123", "", null, { a: 1 }, `${"a".repeat(260)}@example.org`]) {
    assert.equal((await send({ query })).status, 400);
  }
  assert.equal(upstream.mock.callCount(), 0);
});
