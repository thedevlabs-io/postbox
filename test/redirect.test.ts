// ABOUTME: Tests for what a redirect may take along. No network, so https and ports are easy to try.
// ABOUTME: Run with `npm test`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { nextCall } from "../src/core/redirect";
import { buildPair } from "../src/core/request";
import { emptyAuth, emptyBody, type RequestDef } from "../src/core/types";

const scope = {
  globals: [{ key: "page", value: "1", secret: false }],
  space: [{ key: "token", value: "s3cret/+", secret: true }],
};

function redirected(
  change: Partial<RequestDef>,
  to: string,
  from = "https://api.example/x",
  status = 307
) {
  const request: RequestDef = {
    id: "r1",
    spaceId: "s1",
    name: "Test",
    method: "POST",
    url: from,
    params: [],
    headers: [],
    body: emptyBody(),
    auth: emptyAuth(),
    ...change,
  };
  const { live, credentials } = buildPair(request, scope);
  return nextCall(live, credentials, status, to);
}

const row = (key: string, value: string) => ({ key, value, enabled: true });
const json = (text: string) => ({ ...emptyBody(), mode: "json" as const, text });
const form = (value: string) => ({ ...emptyBody(), mode: "form" as const, form: [row("k", value)] });
const OTHER = "https://other.example/";

test("whatever holds a secret or a credential stays behind", () => {
  const headers = [
    row("X-Team", "{{token}}"),
    row("Cookie", "theme=dark"),
    row("X-Api-Key", "typed"),
    row("X-Auth-Token", "typed"),
    row("X-Page", "{{page}}"),
    row("Host", "api.example"),
  ];
  const auth = { ...emptyAuth(), kind: "apiKey" as const, token: "typed-key", headerName: "X-Mine" };
  const { request, leftOut } = redirected({ headers, auth, body: json(`{"k":"{{token}}"}`) }, OTHER);
  assert.deepEqual(request, { ...request, url: OTHER, headers: [["X-Page", "1"]], body: undefined });
  assert.deepEqual(leftOut, ["X-Team", "Cookie", "X-Api-Key", "X-Auth-Token", "X-Mine", "the body"]);
});

test("a header stays behind for its name alone, also when the name itself is a secret", () => {
  const names = [
    "X-Auth",
    "X-Cookie",
    "X-Credential",
    "X-Token",
    "X-Secret",
    "X-Session-Id",
    "X-Password",
    "X-Key",
    "X-Signature",
  ];
  const headers = [...names, "{{token}}", "X-Team"].map((name) => row(name, "typed"));
  const { request, leftOut } = redirected({ headers }, OTHER);
  assert.deepEqual(leftOut, [...names, "s3cret/+"]);
  assert.deepEqual(request.headers, [["X-Team", "typed"]]);
});

test("a body stays behind only when it holds a credential", () => {
  const bearer = { ...emptyAuth(), kind: "bearer" as const, token: "typed & sent" };
  const goesAlong = (change: Partial<RequestDef>) => redirected(change, OTHER).request.body !== undefined;
  assert.equal(goesAlong({ body: json(`{"page":{{page}}}`), auth: bearer }), true);
  assert.equal(goesAlong({ body: form("{{token}}") }), false);
  assert.equal(goesAlong({ body: form("typed & sent"), auth: bearer }), false);
});

test("another port and http after https are another host, the step to https is not", () => {
  const leftOut = (from: string, to: string) =>
    redirected({ headers: [row("X-API-Key", "typed")] }, to, from).leftOut.length > 0;
  assert.equal(leftOut("https://api.example/x", "http://api.example/x"), true);
  assert.equal(leftOut("https://api.example/x", "https://api.example:8443/x"), true);
  assert.equal(leftOut("http://localhost:3000/x", "https://localhost/x"), true);
  assert.equal(leftOut("https://api.example/x", "https://eu.api.example/x"), true);
  assert.equal(leftOut("https://api.example/x", "//other.example/x"), true);
  assert.equal(leftOut("http://api.example/x", "https://other.example/x"), true);
  assert.equal(leftOut("http://api.example/x", "https://api.example:8443/x"), true);
  assert.equal(leftOut("http://api.example/x", "https://api.example/x"), false);
  assert.equal(leftOut("https://api.example/x", "/y"), false);
});

test("the method and the body follow the rules of fetch", () => {
  const next = (method: RequestDef["method"], status: number) => {
    const { request } = redirected({ method, body: json("{}") }, "/y", undefined, status);
    return `${request.method} ${request.body ?? "without a body"}`;
  };
  for (const status of [301, 302, 303]) {
    assert.equal(next("POST", status), "GET without a body");
  }
  assert.equal(next("PUT", 303), "GET without a body");
  assert.equal(next("PUT", 302), "PUT {}");
  assert.equal(next("POST", 308), "POST {}");
  assert.equal(next("HEAD", 303), "HEAD without a body");
});

test("a password that the server puts into the address is not repeated in the failure", () => {
  for (const login of ["ada:hunter2", "hunter2", ":hunter2"]) {
    assert.throws(
      () => redirected({}, `https://${login}@api.example/`),
      (err: Error) => !err.message.includes("hunter2")
    );
  }
});
