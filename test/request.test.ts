// ABOUTME: Tests for turning a RequestDef into a concrete HTTP call.
// ABOUTME: Covers params, auth headers, body modes and secret redaction of the stored copy.

import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPair, buildRequest } from "../src/core/request";
import { emptyAuth, emptyBody, type RequestDef, type Variable } from "../src/core/types";
import { splitUrl } from "../src/core/urlParams";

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

test("an address that is pasted with an encoded query is not encoded again", () => {
  const pasted = splitUrl("https://api.example/search?q=two%20words%26more&caf%C3%A9=1&off=100%&like=%da%");
  const { url } = buildRequest(request({ url: pasted.base, params: pasted.params }), scope);
  assert.equal(
    url,
    "https://api.example/search?q=two%20words%26more&caf%C3%A9=1&off=100%25&like=%25da%25"
  );
});

test("the value of a variable is encoded whatever stands in it", () => {
  const variables = { globals: [], space: [v("text", "%20 & more")] };
  const url = "https://api.example/x?a=1#part";
  const built = buildRequest(
    request({ url, params: [{ key: "{{text}}", value: "%2F{{text}}", enabled: true }] }),
    variables
  );
  assert.equal(built.url, "https://api.example/x?a=1&%2520+%26+more=%2F%2520+%26+more#part");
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
  const { live, safe } = buildPair(
    request({ auth: { ...emptyAuth(), kind: "bearer", token: "{{token}}" } }),
    scope
  );
  assert.equal(header(safe, "authorization"), "Bearer {{token}}");
  assert.equal(JSON.stringify(safe).includes("s3cret"), false);
  // the request actually sent is untouched
  assert.equal(header(live, "authorization"), "Bearer s3cret");
});

test("a secret in a query param does not survive url encoding into the safe copy", () => {
  // A value needing escaping is the case a search-and-replace redactor misses.
  const tricky = { globals: [], space: [{ key: "sig", value: "a+b/c=", secret: true }] };
  const { live, safe } = buildPair(
    request({ url: "https://api.example/x", params: [{ key: "sig", value: "{{sig}}", enabled: true }] }),
    tricky
  );
  assert.ok(live.url.includes(encodeURIComponent("a+b/c=")));
  assert.equal(safe.url, "https://api.example/x?sig={{sig}}");
  assert.equal(JSON.stringify(safe).includes("a+b/c="), false);
});

test("a secret in a form body does not survive form encoding into the safe copy", () => {
  const tricky = { globals: [], space: [{ key: "pw", value: "p@ss word", secret: true }] };
  const { safe } = buildPair(
    request({
      url: "https://api.example/x",
      method: "POST",
      body: { ...emptyBody(), mode: "form", form: [{ key: "pw", value: "{{pw}}", enabled: true }] },
    }),
    tricky
  );
  assert.equal(JSON.stringify(safe).includes("p%40ss"), false);
  assert.equal(JSON.stringify(safe).includes("p@ss word"), false);
});

test("a secret can stand for the host, and the safe copy shows its name", () => {
  const hidden = { globals: [v("Host", "internal.example", true)], space: [v("base", "https://internal.example/v1", true)] };
  const params = [{ key: "page", value: "1", enabled: true }];
  const { live, safe, secretAddress } = buildPair(request({ params }), hidden);
  assert.equal(live.url, "https://internal.example/v1/users?page=1");
  assert.equal(safe.url, "{{base}}/users?page=1");
  assert.equal(secretAddress, true);
  assert.equal(buildPair(request({ url: "https://{{Host}}/x" }), hidden).safe.url, "https://{{Host}}/x");
});

test("basic auth is not reversible from the safe copy", () => {
  const tricky = { globals: [], space: [{ key: "pw", value: "hunter2", secret: true }] };
  const { live, safe } = buildPair(
    request({
      url: "https://api.example/x",
      auth: { ...emptyAuth(), kind: "basic", username: "u", password: "{{pw}}" },
    }),
    tricky
  );
  const encoded = header(live, "authorization")?.replace("Basic ", "") ?? "";
  assert.equal(Buffer.from(encoded, "base64").toString(), "u:hunter2");
  const safeEncoded = header(safe, "authorization")?.replace("Basic ", "") ?? "";
  assert.equal(Buffer.from(safeEncoded, "base64").toString(), "u:{{pw}}");
});

test("GET and HEAD never carry a body, whatever the editor holds", () => {
  for (const method of ["GET", "HEAD"] as const) {
    const built = buildRequest(
      request({ method, body: { ...emptyBody(), mode: "json", text: '{"a":1}' } }),
      scope
    );
    assert.equal(built.body, undefined);
  }
});

test("a secret containing a quote cannot break the JSON body", () => {
  const tricky = { globals: [], space: [{ key: "t", value: 'a"b\\c', secret: true }] };
  const built = buildRequest(
    request({
      url: "https://api.example/x",
      method: "POST",
      body: { ...emptyBody(), mode: "json", text: '{"k":"{{t}}"}' },
    }),
    tricky
  );
  assert.deepEqual(JSON.parse(built.body ?? ""), { k: 'a"b\\c' });
});

test("an unresolvable URL throws rather than sending somewhere unexpected", () => {
  assert.throws(() => buildRequest(request({ url: "{{unknown}}/x" }), scope));
});
