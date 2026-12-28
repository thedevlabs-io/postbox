// ABOUTME: Tests that no form of a secret stays readable in what the history keeps of a response.
// ABOUTME: Run with `npm test`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { redactor } from "../src/core/redact";
import type { Variable } from "../src/core/types";

const secret = (key: string, value: string): Variable => ({ key, value, secret: true });
const scrub = (...space: Variable[]) => redactor({ globals: [], space });

/** Every character that some encoding treats in its own way. */
const AWKWARD = `s3 cr"t/\\\\+&=%~é😀'<b>(x)!`;

test("a secret is found in every form that a server can send back", () => {
  const redact = scrub(secret("token", AWKWARD));
  const inJson = JSON.stringify(AWKWARD);
  const escaped = AWKWARD.replace(/[^\w ]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);
  const forms = {
    "as it is": AWKWARD,
    "in an address": encodeURIComponent(AWKWARD),
    "in an address, small letters": encodeURIComponent(AWKWARD).toLowerCase(),
    "in an address inside an address": encodeURIComponent(encodeURIComponent(AWKWARD)),
    "in a form": new URLSearchParams([["k", AWKWARD]]).toString().slice(2),
    "in JSON": inJson.slice(1, -1),
    "in JSON inside JSON": JSON.stringify(inJson).slice(3, -3),
    "in JSON inside an address": encodeURIComponent(inJson.slice(1, -1)),
    "in JSON with codes": escaped,
    "in base64": Buffer.from(AWKWARD).toString("base64"),
    "in base64 for an address": Buffer.from(AWKWARD).toString("base64url"),
  };
  for (const [name, form] of Object.entries(forms)) {
    // A character of base64 at the end can hold a few bits of the value and of what follows.
    assert.match(redact(`before ${form} after`), /^before \{\{token\}\}\w?=* after$/, name);
  }
});

test("the text around a secret does not hide it", () => {
  const redact = scrub(secret("name", "nina.s3cret"), secret("token", "abc%123&"));
  assert.equal(redact(String.raw`CORP\nina.s3cret and \u0022`), String.raw`CORP\{{name}} and \u0022`);
  assert.equal(redact("100%25abc%25123%26ff"), "100%25{{token}}ff");
  assert.equal(redact("100%abc%123&%ff"), "100%{{token}}%ff");
});

test("a secret is found inside a longer base64 text, wherever it starts", () => {
  const redact = scrub(secret("password", "hunter2"));
  for (const user of ["", "a", "ab", "abc"]) {
    for (const rest of ["", "!", "!!"]) {
      const encoded = Buffer.from(`${user}:hunter2${rest}`).toString("base64");
      const clean = redact(`Authorization: Basic ${encoded}`);
      assert.match(clean, /\{\{password\}\}/, encoded);
      for (let start = 0; start < 4; start++) {
        const run = /[\w+/]*$/.exec(clean.split("{{")[0])?.[0] ?? "";
        assert.doesNotMatch(Buffer.from(run.slice(start), "base64").toString(), /hun/);
      }
    }
  }
});

test("a token comes back without the spaces that it was saved with", () => {
  assert.equal(scrub(secret("token", " abc123 "))("invalid token abc123."), "invalid token {{token}}.");
});

test("the longer of two secrets counts, and a name that was written back stays", () => {
  const redact = scrub(secret("short", "abc"), secret("token", "abc123"), secret("other", "token"));
  assert.equal(redact("abc123 abc token"), "{{token}} {{short}} {{other}}");
  // Both values stand in "abcdef", one over the end of the other. Nothing of either may stay.
  assert.equal(scrub(secret("a", "abcd"), secret("b", "cdef"))("<abcdef>"), "<{{a}}>");
});

test("a secret as long as a file is found too", () => {
  const file = Array.from({ length: 2000 }, (_, i) => `"key ${i}": "+/${i * 7919}"`).join(",\n");
  const redact = scrub(secret("account", file));
  for (const form of [file, JSON.stringify(file).slice(1, -1), Buffer.from(file).toString("base64")]) {
    assert.match(redact(`<${form}>`), /^<\{\{account\}\}\w?=*>$/);
  }
});

test("the host of a secret address is redacted, an everyday word is not", () => {
  const redact = scrub(
    secret("base", "https://internal.example/v1"),
    secret("dev", "http://api:3000")
  );
  assert.equal(redact("api: https://internal.example/login"), "api: https://{{base}}/login");
});

test("without a value to look for, a text stays as it is", () => {
  const plain = { key: "page", value: "1", secret: false };
  assert.equal(scrub(secret("blank", ""), secret("spaces", "  "), plain)("page 1"), "page 1");
});
