import assert from "node:assert/strict";
import { once } from "node:events";
import { request } from "node:http";
import { after, before, test } from "node:test";
import { createApp } from "../server/app.js";

let server;
let port;

before(async () => {
  server = createApp({ lookup: async (input) => ({ received: input }) }).listen(0, "127.0.0.1");
  await once(server, "listening");
  ({ port } = server.address());
});

after(() => server.close());

async function send({ method = "GET", path = "/", headers = {}, body }) {
  const outgoing = request({ host: "127.0.0.1", port, method, path, headers });
  outgoing.end(body);
  const [response] = await once(outgoing, "response");
  response.resume();
  return response.statusCode;
}

test("rejects foreign hosts so other sites cannot use the local server", async () => {
  assert.equal(await send({ headers: { Host: "evil.example" } }), 403);
  assert.equal(await send({ headers: { Host: `localhost:${port}` } }), 200);
});

test("accepts only reasonably sized JSON lookups", async () => {
  const post = (type, body) =>
    send({ method: "POST", path: "/api/lookup", headers: { "Content-Type": type }, body });
  assert.equal(await post("application/json", "{}"), 200);
  assert.equal(await post("text/plain", "{}"), 400);
  assert.equal(await post("application/json", "{"), 400);
  assert.equal(await post("application/json", JSON.stringify({ phone: "1".repeat(3000) })), 400);
});

test("does not serve files outside the asset list", async () => {
  assert.equal(await send({ path: "/../package.json" }), 404);
  assert.equal(await send({ path: "/constructor" }), 404);
});
