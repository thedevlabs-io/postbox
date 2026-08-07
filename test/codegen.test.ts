// ABOUTME: Tests for curl/fetch/axios generation, including shell quoting.
// ABOUTME: Run with `npm test`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { generate } from "../src/core/codegen";
import type { BuiltRequest } from "../src/core/request";

const built: BuiltRequest = {
  method: "POST",
  url: "https://api.example/users?page=1",
  headers: [
    ["Authorization", "Bearer {{token}}"],
    ["Content-Type", "application/json"],
  ],
  body: '{"name":"Ada"}',
  missing: [],
};

test("curl includes method, headers and body", () => {
  const out = generate("curl", built);
  assert.match(out, /curl -X POST 'https:\/\/api\.example\/users\?page=1'/);
  assert.match(out, /-H 'Authorization: Bearer \{\{token\}\}'/);
  assert.match(out, /-d '\{"name":"Ada"\}'/);
});

test("curl escapes a single quote instead of breaking out of the string", () => {
  const out = generate("curl", { ...built, body: "it's" });
  assert.match(out, /-d 'it'\\''s'/);
});

test("fetch emits valid-looking JS with the body as a string", () => {
  const out = generate("fetch", built);
  assert.match(out, /await fetch\("https:\/\/api\.example\/users\?page=1"/);
  assert.match(out, /"method": "POST"|method: "POST"/);
  assert.ok(out.includes('body: "{\\"name\\":\\"Ada\\"}"'));
});

test("axios uses a lowercase method and a data field", () => {
  const out = generate("axios", built);
  assert.match(out, /method: "post"/);
  assert.match(out, /data: /);
});

test("a body-less request generates no body field", () => {
  const bare: BuiltRequest = { ...built, method: "GET", body: undefined };
  assert.equal(generate("fetch", bare).includes("body:"), false);
  assert.equal(generate("axios", bare).includes("data:"), false);
  assert.equal(generate("curl", bare).includes("-d "), false);
});

test("generated snippets carry placeholders, never a resolved secret", () => {
  for (const target of ["curl", "fetch", "axios"] as const) {
    assert.ok(generate(target, built).includes("{{token}}"));
  }
});
