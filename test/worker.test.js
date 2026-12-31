import assert from "node:assert/strict";
import { test } from "node:test";
import { handleRequest } from "../worker/handler.js";
import { queryLeakCheck } from "../worker/leakcheck.js";
import { createQueue } from "../worker/queue.js";

const ORIGIN = "https://phonespill.example";

function send({ query = "6281234567890", origin = ORIGIN, method = "POST", isAllowed = true, search } = {}) {
  const request = new Request(`${ORIGIN}/api/leakcheck`, {
    method,
    headers: { Origin: origin },
    ...(method === "POST" && { body: JSON.stringify({ query }) }),
  });
  return handleRequest(request, { limiter: { limit: async () => ({ success: isAllowed }) }, search });
}

test("rejects unwanted requests without searching", async (context) => {
  const search = context.mock.fn(async () => []);
  assert.equal((await send({ search, origin: "https://other.example" })).status, 403);
  assert.equal((await send({ search, method: "GET" })).status, 405);
  assert.equal((await send({ search, isAllowed: false })).status, 429);
  for (const query of ["username", "123", "", null, { a: 1 }, `${"a".repeat(260)}@example.org`]) {
    assert.equal((await send({ search, query })).status, 400);
  }
  assert.equal(search.mock.callCount(), 0);
});

test("reports a failed search as unavailable", async (context) => {
  context.mock.method(console, "error", () => {});
  const search = async () => {
    throw new Error("offline");
  };
  assert.equal((await send({ search })).status, 502);
});

test("distinguishes an empty LeakCheck answer from a failure", async (context) => {
  const sources = [{ name: "Shop", date: "2020-01" }];
  const answers = [
    Response.json({ success: true, fields: ["password"], sources }),
    Response.json({ success: false, error: "Not found" }),
    Response.json({ success: false, error: "Limit reached" }),
    Response.json({}, { status: 429 }),
  ];
  context.mock.method(globalThis, "fetch", async () => answers.shift());
  assert.deepEqual(await queryLeakCheck("081234567890"), sources);
  assert.deepEqual(await queryLeakCheck("081234567890"), []);
  await assert.rejects(queryLeakCheck("081234567890"));
  await assert.rejects(queryLeakCheck("081234567890"));
});

test("spaces out simultaneous searches and keeps going after a failure", async () => {
  const enqueue = createQueue({ intervalMs: 40 });
  const startedAt = [];
  const task = async () => {
    startedAt.push(performance.now());
    if (startedAt.length === 1) throw new Error("offline");
  };
  const results = await Promise.allSettled([enqueue(task), enqueue(task), enqueue(task)]);
  assert.deepEqual(results.map(({ status }) => status), ["rejected", "fulfilled", "fulfilled"]);
  assert.ok(startedAt[1] - startedAt[0] >= 35);
  assert.ok(startedAt[2] - startedAt[1] >= 35);
});

test("refuses new searches when the queue is full", async () => {
  const enqueue = createQueue({ intervalMs: 1, maxPending: 1 });
  const first = enqueue(async () => "done");
  await assert.rejects(enqueue(async () => "extra"), /full/);
  assert.equal(await first, "done");
  assert.equal(await enqueue(async () => "next"), "next");
});
