// ABOUTME: Tests for rebuilding a request from a recorded call.
// ABOUTME: Run with `npm test`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { requestFromHistory } from "../src/core/replay";
import { buildPair, buildRequest } from "../src/core/request";
import { emptyAuth, type HistoryEntry, type RequestDef } from "../src/core/types";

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

test("a recorded address gets its placeholders back, encoded or not", () => {
  const encoded = requestFromHistory(
    entry({ url: "https://api.example/users/%7B%7Bid%7D%7D?key=%7B%7Bkey%7D%7D&off=100%" })
  );
  assert.equal(encoded.url, "https://api.example/users/{{id}}");
  assert.deepEqual(encoded.params, [
    { key: "key", value: "{{key}}", enabled: true },
    { key: "off", value: "100%", enabled: true },
  ]);
  assert.equal(requestFromHistory(entry({ url: "{{base}}/users?page=1" })).url, "{{base}}/users");
});

test("a call that is made again asks for the same as the recorded one", () => {
  const url = "https://api.example/x?q=two+words&%2550=%2550%25&key=%7B%7Bkey%7D%7D";
  const again = { ...requestFromHistory(entry({ url })), id: "r1", spaceId: "s1" };
  const key = { key: "key", value: "a&b", secret: false };
  const { url: sent } = buildRequest(again, { globals: [key], space: [] });
  assert.equal(sent, "https://api.example/x?q=two+words&%2550=%2550%25&key=a%26b");
});

test("basic auth sends the secret again, and typed basic auth stays a header", () => {
  const scope = { globals: [], space: [{ key: "pw", value: "a:b", secret: true }] };
  const again = (requestHeaders: [string, string][]): RequestDef => ({
    ...requestFromHistory(entry({ requestHeaders })),
    id: "r1",
    spaceId: "s1",
  });
  const auth = { ...emptyAuth(), kind: "basic", username: "ada", password: "x:{{pw}}" } as const;
  const { live, safe } = buildPair({ ...again([["Accept", "text/plain"]]), auth }, scope);
  assert.deepEqual(buildPair(again(safe.headers), scope).live.headers, live.headers);

  const typed = again([["Authorization", "Basic YWRhOnB3"]]);
  assert.equal(typed.auth.kind, "none");
  assert.deepEqual(typed.headers, [
    { key: "Authorization", value: "Basic YWRhOnB3", enabled: true },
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
