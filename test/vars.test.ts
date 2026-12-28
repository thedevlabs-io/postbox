// ABOUTME: Tests for variable substitution and scope precedence.
// ABOUTME: Run with `npm test`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { lookup, substitute } from "../src/core/vars";
import type { Variable } from "../src/core/types";

const v = (key: string, value: string, secret = false): Variable => ({ key, value, secret });

const scope = {
  globals: [v("base", "https://global.example"), v("shared", "g")],
  space: [v("base", "https://space.example"), v("token", "abc123", true)],
};

test("space variables win over globals", () => {
  assert.equal(lookup(scope, "base"), "https://space.example");
  assert.equal(lookup(scope, "shared"), "g");
});

test("substitutes every reference", () => {
  const result = substitute("{{base}}/users?k={{shared}}", scope);
  assert.equal(result.text, "https://space.example/users?k=g");
  assert.deepEqual(result.missing, []);
});

test("undefined variables are left intact and reported once", () => {
  const result = substitute("{{nope}}/{{nope}}/{{base}}", scope);
  assert.equal(result.text, "{{nope}}/{{nope}}/https://space.example");
  assert.deepEqual(result.missing, ["nope"]);
});

test("whitespace inside the braces is tolerated", () => {
  assert.equal(substitute("{{ base }}", scope).text, "https://space.example");
});
