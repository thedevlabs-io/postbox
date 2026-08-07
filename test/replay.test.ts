// ABOUTME: Tests for rebuilding a request from a recorded call, and for the first-run seed.
// ABOUTME: Run with `npm test`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { requestFromHistory } from "../src/core/replay";
import { starterRequest } from "../src/core/seed";
import type { HistoryEntry } from "../src/core/types";

function entry(overrides: Partial<HistoryEntry> = {}): HistoryEntry {
  return {
    id: "h1",
    at: 0,
    requestId: "r1",
    spaceName: "thedevlabs",
    name: "List users",
    method: "GET",
    url: "https://api.example/users?page=1&q=two+words",
    requestHeaders: [["Authorization", "Bearer {{token}}"]],
    requestBody: "",
    ...overrides,
  };
}

test("query params are split back out of the recorded url", () => {
  const rebuilt = requestFromHistory(entry());
  assert.equal(rebuilt.url, "https://api.example/users");
  assert.deepEqual(rebuilt.params, [
    { key: "page", value: "1", enabled: true },
    { key: "q", value: "two words", enabled: true },
  ]);
});

test("a url with no query survives untouched", () => {
  const rebuilt = requestFromHistory(entry({ url: "https://api.example/users" }));
  assert.equal(rebuilt.url, "https://api.example/users");
  assert.deepEqual(rebuilt.params, []);
});

test("placeholders are preserved, so secrets re-resolve rather than replay stale", () => {
  const rebuilt = requestFromHistory(entry());
  assert.deepEqual(rebuilt.headers, [
    { key: "Authorization", value: "Bearer {{token}}", enabled: true },
  ]);
});

test("a json body is restored in json mode", () => {
  const rebuilt = requestFromHistory(
    entry({
      method: "POST",
      requestHeaders: [["Content-Type", "application/json"]],
      requestBody: '{"a":1}',
    })
  );
  assert.equal(rebuilt.body.mode, "json");
  assert.equal(rebuilt.body.text, '{"a":1}');
});

test("a body with no json content type is restored as text", () => {
  const rebuilt = requestFromHistory(entry({ method: "POST", requestBody: "hello" }));
  assert.equal(rebuilt.body.mode, "text");
});

test("no body recorded means no body mode", () => {
  assert.equal(requestFromHistory(entry()).body.mode, "none");
});

test("the starter request is runnable as-is", () => {
  const starter = starterRequest();
  assert.equal(starter.method, "GET");
  assert.ok(starter.url.includes("{{base}}"));
  assert.equal(starter.auth.kind, "none");
});
