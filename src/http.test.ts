// ABOUTME: Tests for turning a RequestDef into a concrete HTTP call.
// ABOUTME: Covers params, auth headers, body modes and secret redaction of the stored copy.

import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRequest, redactBuilt } from "./http";
import { emptyAuth, emptyBody, type RequestDef, type Variable } from "./types";

const v = (key: string, value: string, secret = false): Variable => ({ key, value, secret });

const scope = {
  globals: [v("base", "https://api.example")],
  space: [v("token", "s3cret", true)],
};

function request(overrides: Partial<RequestDef> = {}): RequestDef {
  return {
    id: "r1",
    spaceId: "s1",
    name: "Test",
    method: "GET",
    url: "{{base}}/users",
    params: [],
    headers: [],
    body: emptyBody(),
    auth: emptyAuth(),
    ...overrides,
  };
}

const header = (built: { headers: [string, string][] }, name: string): string | undefined =>
  built.headers.find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1];

test("substitutes the URL and appends enabled params only", () => {
  const built = buildRequest(
    request({
      params: [
        { key: "page", value: "1", enabled: true },
        { key: "skip", value: "x", enabled: false },
      ],
    }),
    scope
  );
  assert.equal(built.url, "https://api.example/users?page=1");
});

test("blank keys are ignored rather than sent as empty params", () => {
  const built = buildRequest(
    request({ params: [{ key: "  ", value: "1", enabled: true }] }),
    scope
  );
  assert.equal(built.url, "https://api.example/users");
});

test("bearer auth resolves through a secret variable", () => {
  const built = buildRequest(
    request({ auth: { ...emptyAuth(), kind: "bearer", token: "{{token}}" } }),
    scope
  );
  assert.equal(header(built, "authorization"), "Bearer s3cret");
});

test("basic auth is base64 encoded", () => {
  const built = buildRequest(
    request({ auth: { ...emptyAuth(), kind: "basic", username: "u", password: "p" } }),
    scope
  );
  assert.equal(header(built, "authorization"), `Basic ${Buffer.from("u:p").toString("base64")}`);
});

test("an api key goes in its configured header", () => {
  const built = buildRequest(
    request({
      auth: { ...emptyAuth(), kind: "apiKey", token: "{{token}}", headerName: "X-Key" },
    }),
    scope
  );
  assert.equal(header(built, "x-key"), "s3cret");
});

test("empty auth adds no header at all", () => {
  const built = buildRequest(request({ auth: { ...emptyAuth(), kind: "bearer", token: "" } }), scope);
  assert.equal(header(built, "authorization"), undefined);
});

test("json body sets a content type unless one is already set", () => {
  const built = buildRequest(
    request({ method: "POST", body: { ...emptyBody(), mode: "json", text: '{"a":1}' } }),
    scope
  );
  assert.equal(built.body, '{"a":1}');
  assert.equal(header(built, "content-type"), "application/json");

  const explicit = buildRequest(
    request({
      method: "POST",
      headers: [{ key: "Content-Type", value: "application/vnd.api+json", enabled: true }],
      body: { ...emptyBody(), mode: "json", text: "{}" },
    }),
    scope
  );
  assert.equal(header(explicit, "content-type"), "application/vnd.api+json");
});

test("form bodies are urlencoded", () => {
  const built = buildRequest(
    request({
      method: "POST",
      body: {
        ...emptyBody(),
        mode: "form",
        form: [
          { key: "a", value: "1", enabled: true },
          { key: "b", value: "two words", enabled: true },
        ],
      },
    }),
    scope
  );
  assert.equal(built.body, "a=1&b=two+words");
  assert.equal(header(built, "content-type"), "application/x-www-form-urlencoded");
});

test("missing variables are collected from every part of the request", () => {
  const built = buildRequest(
    request({
      url: "{{base}}/{{missingPath}}",
      headers: [{ key: "X-Trace", value: "{{missingTrace}}", enabled: true }],
    }),
    scope
  );
  assert.deepEqual(built.missing.sort(), ["missingPath", "missingTrace"]);
});

test("the copy kept for history carries no live secret", () => {
  const built = buildRequest(
    request({ auth: { ...emptyAuth(), kind: "bearer", token: "{{token}}" } }),
    scope
  );
  const safe = redactBuilt(built, scope);
  assert.equal(header(safe, "authorization"), "Bearer {{token}}");
  assert.equal(JSON.stringify(safe).includes("s3cret"), false);
  // the request actually sent is untouched
  assert.equal(header(built, "authorization"), "Bearer s3cret");
});

test("an unresolvable URL throws rather than sending somewhere unexpected", () => {
  assert.throws(() => buildRequest(request({ url: "{{unknown}}/x" }), scope));
});
