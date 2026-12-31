import assert from "node:assert/strict";
import { test } from "node:test";
import { lookup } from "../server/lookup.js";
import { InputError } from "../server/phone.js";
import { parseLeakCheck, parseXposedOrNot } from "../server/sources.js";

const breach = (Name, Domain, BreachDate, extra = {}) => ({
  Name,
  Domain,
  BreachDate,
  DataClasses: ["Phone numbers"],
  IsSensitive: false,
  ...extra,
});

function fakeSources({ leaks = {}, emailLeaks = [], catalogue = [] } = {}) {
  const queries = [];
  return {
    queries,
    loadCatalogue: async () => catalogue,
    searchLeakCheck: async (query) => {
      queries.push(query);
      if (leaks[query] instanceof Error) throw leaks[query];
      return leaks[query] ?? [];
    },
    searchXposedOrNot: async () => emailLeaks,
  };
}

const hit = (name, date, dataClasses = []) => ({ name, date, dataClasses });

test("searches every stored format of a number once, for any country", async () => {
  const cases = [
    ["0812-3456-7890", "ID", ["6281234567890", "81234567890", "081234567890"]],
    ["+62 812 3456 7890", "US", ["6281234567890", "81234567890", "081234567890"]],
    ["07400 123456", "GB", ["447400123456", "7400123456", "07400123456"]],
    ["(213) 373-4253", "US", ["12133734253", "2133734253"]],
  ];
  for (const [phone, country, expected] of cases) {
    const sources = fakeSources();
    await lookup({ phone, country }, sources);
    assert.deepEqual(sources.queries, expected);
  }
});

test("rejects invalid input before sending any request", async () => {
  const sources = fakeSources();
  const inputs = [
    { phone: "0812", country: "ID" },
    { phone: "081234567890", country: "XX" },
    { country: "ID" },
    { phone: "081234567890", country: "ID", email: "not-an-email" },
  ];
  for (const input of inputs) await assert.rejects(lookup(input, sources), InputError);
  assert.deepEqual(sources.queries, []);
});

test("lists exact matches first, then sorts by earliest date", async () => {
  const sources = fakeSources({
    leaks: {
      6281234567890: [hit("Newer", "2024-11"), hit("Undated", null), hit("Older", "2019-01")],
      81234567890: [hit("LocalFormat", "2009-01")],
    },
  });
  const { phone: { findings } } = await lookup({ phone: "081234567890", country: "ID" }, sources);
  assert.deepEqual(findings.map(({ name, certain }) => [name, certain]), [
    ["Older", true],
    ["Newer", true],
    ["Undated", true],
    ["LocalFormat", false],
  ]);
});

test("merges the same incident and links to its breach page", async () => {
  const sources = fakeSources({
    leaks: { "a@example.org": [hit("Shop.co.id", "2020-04")] },
    emailLeaks: [hit("shop.co.id", "2020", ["Passwords"])],
    catalogue: [breach("Shop", "shop.co.id", "2020-04-17")],
  });
  const { email } = await lookup({ phone: "081234567890", country: "ID", email: "a@example.org" }, sources);
  assert.deepEqual(email.findings, [
    {
      name: "Shop.co.id",
      date: "2020-04",
      url: "https://haveibeenpwned.com/Breach/Shop",
      isStealerLog: false,
      certain: true,
      dataClasses: ["Phone numbers", "Passwords"],
    },
  ]);
});

test("reports email breaches without phone data separately from the number", async () => {
  const sources = fakeSources({
    leaks: { "a@example.org": [hit("Stealer Logs", null)] },
    emailLeaks: [hit("MalwareDump", "2025", ["Passwords"])],
  });
  const { phone, email } = await lookup({ phone: "081234567890", country: "ID", email: "a@example.org" }, sources);
  assert.deepEqual(phone.findings, []);
  assert.deepEqual(
    email.findings.map(({ name, url, isStealerLog }) => [name, url, isStealerLog]),
    [
      ["MalwareDump", null, false],
      ["Stealer Logs", "https://haveibeenpwned.com/Dashboard", true],
    ],
  );
});

test("links breaches whose name looks like a domain", async () => {
  const sources = fakeSources({
    emailLeaks: [hit("Naz.API", "2023")],
    catalogue: [breach("NazApi", "", "2023-09-20")],
  });
  const { email } = await lookup({ phone: "081234567890", country: "ID", email: "a@example.org" }, sources);
  assert.equal(email.findings[0].url, "https://haveibeenpwned.com/Breach/NazApi");
});

test("returns no email result when no email is given", async () => {
  const { email } = await lookup({ phone: "081234567890", country: "ID" }, fakeSources());
  assert.equal(email, null);
});

test("never exposes the name of a sensitive source", async () => {
  const sources = fakeSources({
    leaks: { 6281234567890: [hit("Private.com", "2015-07"), hit("Shop", "2020-01")] },
    catalogue: [breach("Private", "private.com", "2015-07-01", { IsSensitive: true })],
  });
  const result = await lookup({ phone: "081234567890", country: "ID" }, sources);
  assert.equal(result.phone.hiddenCount, 1);
  assert.doesNotMatch(JSON.stringify(result), /private/i);
});

test("keeps results from other sources when one fails", async () => {
  const sources = fakeSources({
    leaks: { 6281234567890: new Error("HTTP 429"), "081234567890": [hit("Shop", "2020-01")] },
  });
  const { phone: { findings, incomplete } } = await lookup({ phone: "081234567890", country: "ID" }, sources);
  assert.equal(findings.length, 1);
  assert.equal(incomplete, true);
});

test("distinguishes an empty answer from a source failure", () => {
  assert.deepEqual(parseLeakCheck({ success: false, error: "Not found" }), []);
  assert.throws(() => parseLeakCheck({ success: false, error: "Limit reached" }));
  assert.deepEqual(parseXposedOrNot({ ExposedBreaches: null }), []);
});
