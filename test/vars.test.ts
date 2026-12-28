// ABOUTME: Tests for variable substitution, scope precedence and secret redaction.
// ABOUTME: Run with `npm test`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { lookup, redactSecrets, referenced, secretValues, substitute } from "../src/core/vars";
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

test("secret values are listed longest first so overlapping values redact cleanly", () => {
  const withOverlap = {
    globals: [v("short", "abc", true)],
    space: [v("long", "abc123", true)],
  };
  const lengths = secretValues(withOverlap).map((s) => s.value.length);
  assert.deepEqual(lengths, [...lengths].sort((a, b) => b - a));
});

test("every encoding a secret might come back in is redacted", () => {
  // A response can echo a secret percent-encoded or base64'd; all forms must go.
  const tricky = { globals: [], space: [v("sig", "a+b/c=", true)] };
  const forms = secretValues(tricky).map((s) => s.value);
  assert.ok(forms.includes("a+b/c="));
  assert.ok(forms.includes(encodeURIComponent("a+b/c=")));
  assert.ok(forms.includes(Buffer.from("a+b/c=").toString("base64")));

  const echoed = `raw=a+b/c= enc=${encodeURIComponent("a+b/c=")}`;
  const clean = redactSecrets(echoed, secretValues(tricky));
  assert.equal(clean.includes("a%2Bb"), false);
  assert.equal(clean.includes("a+b/c="), false);
});

test("the host of a secret address is redacted, an everyday word is not", () => {
  const secrets = secretValues({
    globals: [v("dev", "http://api:3000", true)],
    space: [v("base", "https://internal.example/v1", true)],
  });
  assert.equal(
    redactSecrets("api: https://internal.example/login", secrets),
    "api: https://{{base}}/login"
  );
});

test("redaction writes secret values back as their variable name", () => {
  const text = "Authorization: Bearer abc123";
  assert.equal(
    redactSecrets(text, secretValues(scope)),
    "Authorization: Bearer {{token}}"
  );
});

test("redaction never leaves the raw secret behind", () => {
  const body = JSON.stringify({ token: "abc123", nested: { again: "abc123" } });
  assert.equal(redactSecrets(body, secretValues(scope)).includes("abc123"), false);
});

test("empty secret values are not redacted, which would replace everything", () => {
  const empty = { globals: [], space: [v("blank", "", true)] };
  assert.equal(redactSecrets("anything", secretValues(empty)), "anything");
});

test("referenced lists each name once", () => {
  assert.deepEqual(referenced("{{a}}/{{b}}/{{a}}"), ["a", "b"]);
});
