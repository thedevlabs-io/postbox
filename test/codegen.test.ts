// ABOUTME: Tests for curl/fetch/axios generation, including shell quoting.
// ABOUTME: Run with `npm test`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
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

const base64 = (text: string): string => Buffer.from(text).toString("base64");

/** Runs a snippet and returns the headers that it hands to fetch or axios. */
async function headersFrom(snippet: string): Promise<unknown> {
  let headers: unknown;
  const call = (...args: { headers: unknown }[]): object => {
    headers = args.at(-1)?.headers;
    return { json: () => ({}) };
  };
  await runInNewContext(`(async () => {${snippet}})()`, { fetch: call, axios: call, btoa });
  return { ...(headers as object) };
}

test("a placeholder in basic auth can be read and filled in", async () => {
  const basic: BuiltRequest = {
    ...built,
    headers: [
      ["Accept", "text/plain"],
      ["Authorization", `Basic ${base64("ada:{{pw}}")}`],
    ],
  };
  assert.match(generate("curl", basic), /-H 'Accept: text\/plain' \\\n {2}-u 'ada:\{\{pw\}\}'/);
  for (const target of ["fetch", "axios"] as const) {
    const filledIn = generate(target, basic).replace("{{pw}}", "hunter2");
    assert.deepEqual(await headersFrom(filledIn), {
      Accept: "text/plain",
      Authorization: `Basic ${base64("ada:hunter2")}`,
    });
  }
});

test("basic auth without a placeholder is copied as it is sent", () => {
  const value = `Basic ${base64("ada:hunter2")}`;
  for (const target of ["curl", "fetch", "axios"] as const) {
    assert.ok(generate(target, { ...built, headers: [["Authorization", value]] }).includes(value));
  }
});

test("generated snippets carry placeholders, never a resolved secret", () => {
  for (const target of ["curl", "fetch", "axios"] as const) {
    assert.ok(generate(target, built).includes("{{token}}"));
  }
});
